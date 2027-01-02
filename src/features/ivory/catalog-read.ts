import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { IvorySearchRequest } from "./search";
import type { IvoryCity } from "./types";
import { toIvoryCatalogProduct, type IvoryCatalogRow } from "./catalog-dto";

export const IVORY_CATALOG_READ_MAX_MS = 12_000;
const PRODUCT_TYPES = new Set(["bouquet","flower-basket","stand-tray","stand-congrats","stand-funeral","christmas-tree"]);

/** Only bound PostgreSQL parameters. No user-supplied SQL, inventory cache, seeding,
 * N+1 reads or early result limit. Rank every matching published city's candidate. */
export function ivoryCatalogQuery(city: IvoryCity, request: Pick<IvorySearchRequest,"sku"|"productType">&{slug?:string}) {
  const type = request.productType && PRODUCT_TYPES.has(request.productType) ? request.productType : undefined;
  const sku = request.sku && /^SF-[A-Z0-9-]{2,40}$/.test(request.sku) ? request.sku : undefined;
  const typeFilter = type ? Prisma.sql`AND p."productType" = ${type}` : Prisma.empty;
  const skuFilter = sku ? Prisma.sql`AND p."sku" = ${sku}` : Prisma.empty;
  const slug=request.slug&&/^[a-z0-9][a-z0-9-]{0,199}$/.test(request.slug)?request.slug:undefined;
  const slugFilter=slug?Prisma.sql`AND p."slug" = ${slug}`:Prisma.empty;
  if((request.productType&&!type)||(request.sku&&!sku)||(request.slug&&!slug)) throw Error("invalid_catalog_filter");
  return Prisma.sql`
    SELECT p."id", p."slug", p."sku", p."price", p."priceSm", p."priceMd", p."priceLg",
      p."image", p."productType", p."accent",
      p."nameEn", p."nameVi", p."nameRu", p."nameKo", p."nameZh",
      p."tagEn", p."tagVi", p."tagRu", p."tagKo", p."tagZh",
      p."ratingSum", p."ratingCount", p."sortOrder",
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', c."id", 'slug', c."slug",
          'nameEn', c."nameEn", 'nameVi', c."nameVi", 'sortOrder', c."sortOrder"))
        FROM "ProductCategory" pc JOIN "Category" c ON c."id" = pc."categoryId"
        WHERE pc."productId" = p."id" AND c."active" = TRUE
      ), '[]'::jsonb) AS categories,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('slug', ca."slug", 'kind', ca."kind",
          'nameEn', ca."nameEn", 'nameVi', ca."nameVi", 'confidence', pa."confidence"))
        FROM "ProductAttribute" pa JOIN "CatalogAttribute" ca ON ca."id" = pa."attributeId"
        WHERE pa."productId" = p."id" AND ca."active" = TRUE
      ), '[]'::jsonb) AS attributes,
      COALESCE(a."mainFlowers", ARRAY[]::text[]) AS "mainFlowers",
      COALESCE(a."secondaryFlowers", ARRAY[]::text[]) AS "secondaryFlowers"
    FROM "City" city
    JOIN "Product" p ON p."published" = TRUE
    LEFT JOIN "CatalogAiState" ai ON ai."productId" = p."id"
    LEFT JOIN "ProductAnalysis" a ON a."productId" = p."id"
      AND a."imageHash" = p."imageHash"
      AND a."confidence" >= 0.6
      AND NOT COALESCE(ai."mode" = 'image' AND ai."status" <> 'done', FALSE)
      AND NOT COALESCE('flower' = ANY(ai."staffGroups"), FALSE)
      AND NOT EXISTS (
        SELECT 1 FROM "ProductAttribute" manual
        JOIN "CatalogAttribute" ma ON ma."id" = manual."attributeId"
        WHERE manual."productId" = p."id" AND ma."kind" = 'flower' AND manual."confidence" >= 1
      )
    WHERE city."slug" = ${city} AND city."status" = 'open'
      AND NOT EXISTS (
        SELECT 1 FROM "ProductCityAvailability" blocked
        WHERE blocked."productId" = p."id" AND blocked."cityId" = city."id" AND blocked."available" = FALSE
      )
      ${typeFilter} ${skuFilter} ${slugFilter}
    ORDER BY p."sortOrder" ASC, p."createdAt" ASC, p."id" ASC
  `;
}

/** Only a read is deadline-limited, never customer/assistant persistence.
 * The DB also enforces a scoped statement timeout and rolls back a timed-out read. */
export async function withIvoryReadDeadline<T>(read:()=>Promise<T>, ms=IVORY_CATALOG_READ_MAX_MS):Promise<T>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    return await Promise.race([Promise.resolve().then(read),new Promise<never>((_,reject)=>{
      timer=setTimeout(()=>reject(Error("ivory_read_timeout")),ms);
    })]);
  } finally {if(timer)clearTimeout(timer)}
}

export async function listIvoryDiscoveryCatalog(city:IvoryCity,request:Pick<IvorySearchRequest,"sku"|"productType">&{slug?:string}){
  const statement=ivoryCatalogQuery(city,request);
  const rows=await withIvoryReadDeadline(()=>prisma.$transaction(async tx=>{
    // SET LOCAL does not modify database configuration outside this read transaction.
    await tx.$executeRaw`SET LOCAL statement_timeout = '7000ms'`;
    return tx.$queryRaw<IvoryCatalogRow[]>(statement);
  },{maxWait:2000,timeout:10000}));
  return rows.map(toIvoryCatalogProduct).filter(p=>p.price>0);
}
