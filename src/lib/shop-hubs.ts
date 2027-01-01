import { parseCatalogSearchParams, type CatalogQuery } from "@/lib/catalog-query";
import { PRODUCT_TYPES } from "@/lib/product-types";

export const INDEXABLE_OCCASION_HUBS = [
  "birthday",
  "anniversary",
  "congratulations",
] as const;

export const INDEXABLE_FLOWER_HUBS = ["rose"] as const;

export const DANANG_SALES_HUBS = [
  { facet: "type", slug: "bouquet" },
  { facet: "type", slug: "flower-basket" },
  { facet: "type", slug: "stand-congrats" },
  { facet: "type", slug: "stand-funeral" },
  { facet: "category", slug: "birthday" },
  { facet: "flower", slug: "rose" },
] as const;

export type DanangSalesSlug = (typeof DANANG_SALES_HUBS)[number]["slug"];

export function danangSalesPath(item: (typeof DANANG_SALES_HUBS)[number]) {
  return `/shop?city=danang&${item.facet}=${item.slug}`;
}

export type ShopHub =
  | { kind: "local"; city: "danang"; slug: DanangSalesSlug; path: string }
  | { kind: "city"; city: "dalat" | "danang"; path: string }
  | { kind: "type"; slug: string; path: string }
  | { kind: "occasion"; slug: (typeof INDEXABLE_OCCASION_HUBS)[number]; path: string }
  | { kind: "flower"; slug: (typeof INDEXABLE_FLOWER_HUBS)[number]; path: string };

type RawSearch = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isBareCatalog(query: CatalogQuery) {
  return (
    !query.q &&
    query.minPrice == null &&
    query.maxPrice == null &&
    !query.accents?.length &&
    !query.sizes?.length &&
    !query.colors?.length &&
    !query.attrStyles?.length &&
    !query.styles?.length
  );
}

export function parseShopSearch(raw: RawSearch): CatalogQuery {
  return parseCatalogSearchParams({
    q: raw.q,
    category: raw.category,
    type: raw.type,
    min: raw.min,
    max: raw.max,
    sort: raw.sort,
    accent: raw.accent,
    style: raw.style,
    attrStyle: raw.attrStyle,
    size: raw.size,
    flower: raw.flower,
    color: raw.color,
    page: raw.page,
  });
}

/** One indexable hub at a time, including its paginated sequence. */
export function resolveShopHub(raw: RawSearch): ShopHub | null {
  const query = parseShopSearch(raw);
  if (!isBareCatalog(query)) return null;

  const city = first(raw.city)?.trim().toLowerCase();
  const type = query.productType;
  const occasions = query.categories ?? [];
  const flowers = query.flowers ?? [];
  const dimensions = [
    city === "dalat" || city === "danang" ? "city" : "",
    type ? "type" : "",
    occasions.length ? "occasion" : "",
    flowers.length ? "flower" : "",
  ].filter(Boolean);
  if (city === "danang" && dimensions.length === 2) {
    const local = DANANG_SALES_HUBS.find((item) =>
      item.facet === "type" ? item.slug === type :
      item.facet === "category" ? occasions.length === 1 && item.slug === occasions[0] :
      flowers.length === 1 && item.slug === flowers[0],
    );
    if (local) return { kind: "local", city, slug: local.slug, path: danangSalesPath(local) };
  }
  if (dimensions.length !== 1) return null;

  if (dimensions[0] === "city" && (city === "dalat" || city === "danang")) {
    return { kind: "city", city, path: `/shop?city=${city}` };
  }
  if (
    dimensions[0] === "type" &&
    type &&
    PRODUCT_TYPES.some((row) => row.slug === type)
  ) {
    return {
      kind: "type",
      slug: type,
      path: `/shop?type=${encodeURIComponent(type)}`,
    };
  }
  if (
    dimensions[0] === "occasion" &&
    occasions.length === 1 &&
    INDEXABLE_OCCASION_HUBS.includes(
      occasions[0] as (typeof INDEXABLE_OCCASION_HUBS)[number],
    )
  ) {
    const slug = occasions[0] as (typeof INDEXABLE_OCCASION_HUBS)[number];
    return { kind: "occasion", slug, path: `/shop?category=${slug}` };
  }
  if (
    dimensions[0] === "flower" &&
    flowers.length === 1 &&
    INDEXABLE_FLOWER_HUBS.includes(
      flowers[0] as (typeof INDEXABLE_FLOWER_HUBS)[number],
    )
  ) {
    const slug = flowers[0] as (typeof INDEXABLE_FLOWER_HUBS)[number];
    return { kind: "flower", slug, path: `/shop?flower=${slug}` };
  }
  return null;
}

/**
 * A real listing page has different products from page 1. Keep its own
 * canonical (including city or a curated facet). Other filter combinations
 * retain the existing /shop consolidation policy.
 * actualPage accounts for the catalog clamping an out-of-range request.
 */
export function shopCanonicalPath(raw: RawSearch, actualPage?: number): string {
  const query = parseShopSearch(raw);
  const hub = resolveShopHub(raw);
  const plainCatalog =
    isBareCatalog(query) &&
    !query.productType &&
    !query.categories?.length &&
    !query.flowers?.length;
  if (!hub && !plainCatalog) return "/shop";
  const base = hub?.path ?? "/shop";
  // Alternate sort orders are not separate indexable listing sequences.
  const page = query.sort && query.sort !== "featured" ? 1 : (actualPage ?? query.page ?? 1);
  return page > 1
    ? `${base}${base.includes("?") ? "&" : "?"}page=${page}`
    : base;
}

export function shopHubPaths(): string[] {
  return [
    "/shop?city=danang",
    "/shop?city=dalat",
    ...PRODUCT_TYPES.map((row) => `/shop?type=${row.slug}`),
    ...INDEXABLE_OCCASION_HUBS.map((slug) => `/shop?category=${slug}`),
    ...INDEXABLE_FLOWER_HUBS.map((slug) => `/shop?flower=${slug}`),
    ...DANANG_SALES_HUBS.map(danangSalesPath),
  ];
}

/** Same availability rule as buildCatalogWhere: only explicit city blocks hide published products. */
type SitemapStockProduct = {
  productType: string;
  cityStock: { available: boolean; city: { slug: string } }[];
  categories: { category: { slug: string; active: boolean } }[];
  attributes: { attribute: { slug: string; kind: string } }[];
};

export function shopHubPathsWithStock(products: readonly SitemapStockProduct[]): string[] {
  const available = (product: SitemapStockProduct, city: string) =>
    !product.cityStock.some((stock) => stock.city.slug === city && !stock.available);
  return shopHubPaths().filter((path) => {
    if (path === "/shop?type=stand-tray") {
      return products.some((product) => product.productType === "stand-tray" &&
        (available(product, "danang") || available(product, "dalat")));
    }
    const local = DANANG_SALES_HUBS.find((item) => path === danangSalesPath(item));
    if (!local) return true;
    return products.some((product) => available(product, "danang") && (
      local.facet === "type" ? product.productType === local.slug :
      local.facet === "category" ? product.categories.some(({ category }) =>
        category.active && category.slug === local.slug) :
      product.attributes.some(({ attribute }) =>
        attribute.kind === "flower" && attribute.slug === local.slug)
    ));
  });
}
