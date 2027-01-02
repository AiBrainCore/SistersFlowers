import type { Product, ProductAttributePublic } from "@/data/products";
import type { CategoryPublic } from "@/lib/categories";
import { getNetworkListPrice } from "@/lib/network-pricing";
import { baseSizePrices } from "@/lib/product-sizes";
import { localeTextFromColumns } from "@/lib/locale-text";

/** The deliberately small, fresh search projection. No narrative copy, analysis JSON,
 * image bytes, buyer data, internal IDs in responses, or relations beyond search clues. */
export type IvoryCatalogRow = {
  id: string; slug: string; sku: string; price: number;
  priceSm: number | null; priceMd: number | null; priceLg: number | null;
  image: string; productType: string; accent: string;
  nameEn: string; nameVi: string; nameRu: string; nameKo: string; nameZh: string;
  tagEn: string; tagVi: string; tagRu: string; tagKo: string; tagZh: string;
  ratingSum: number; ratingCount: number; sortOrder: number;
  categories: CategoryPublic[];
  attributes: ProductAttributePublic[];
  mainFlowers: string[]; secondaryFlowers: string[];
};
export type IvoryCatalogProduct = Product & {
  ivoryMainFlowers?: string[];
  ivorySecondaryFlowers?: string[];
};

/** Card pricing uses exactly the same network size ladder as checkout. */
export function toIvoryCatalogProduct(row: IvoryCatalogRow): IvoryCatalogProduct {
  const partial = { price: row.price, productType: row.productType, sizePrices: baseSizePrices(row) };
  return {
    ...partial, price:getNetworkListPrice(partial), id:row.id, slug:row.slug, sku:row.sku, image:row.image,
    accent:row.accent, published:true, ratingSum:row.ratingSum, ratingCount:row.ratingCount, sortOrder:row.sortOrder,
    names:localeTextFromColumns({en:row.nameEn,vi:row.nameVi,ru:row.nameRu,ko:row.nameKo,zh:row.nameZh}),
    tags:localeTextFromColumns({en:row.tagEn,vi:row.tagVi,ru:row.tagRu,ko:row.tagKo,zh:row.tagZh}),
    // Marketing text is intentionally not evidence of a flower physically in the arrangement.
    blurb:{en:"",vi:""}, story:{en:"",vi:""},
    categories:row.categories, attributes:row.attributes,
    ivoryMainFlowers:row.mainFlowers, ivorySecondaryFlowers:row.secondaryFlowers,
  };
}
