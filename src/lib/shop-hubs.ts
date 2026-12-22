import { parseCatalogSearchParams, type CatalogQuery } from "@/lib/catalog-query";
import { PRODUCT_TYPES } from "@/lib/product-types";

export const INDEXABLE_OCCASION_HUBS = [
  "birthday",
  "anniversary",
  "congratulations",
] as const;

export const INDEXABLE_FLOWER_HUBS = ["rose"] as const;

export type ShopHub =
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
    (query.page == null || query.page <= 1)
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

/** One indexable hub at a time. Combined filters stay canonical to /shop. */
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

export function shopHubPaths(): string[] {
  return [
    "/shop?city=danang",
    "/shop?city=dalat",
    ...PRODUCT_TYPES.map((row) => `/shop?type=${row.slug}`),
    ...INDEXABLE_OCCASION_HUBS.map((slug) => `/shop?category=${slug}`),
    ...INDEXABLE_FLOWER_HUBS.map((slug) => `/shop?flower=${slug}`),
  ];
}
