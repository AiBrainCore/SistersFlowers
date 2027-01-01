/**
 * Client-safe catalog URL/query helpers.
 * Keep this free of prisma / next/headers so Client Components can import it.
 */

import { isCityQuerySlug } from "@/lib/city-slugs";

export type CatalogSort = "newest" | "price-asc" | "price-desc" | "featured";

/**
 * Shop price presets (URL `size=` keeps the historical param name).
 * under500 / mid500 / mid800 / over1200 — not bouquet S/M/L sizes.
 */
export type CatalogSizeBand =
  | "under500"
  | "mid500"
  | "mid800"
  | "over1200"
  /** @deprecated legacy URLs — mapped in parseCatalogSearchParams */
  | "mini"
  | "classic"
  | "grand";
export type CatalogStyle = "mix" | "garden" | "ribbon" | "wrapped";

export const CATALOG_PRICE_PRESETS: Exclude<
  CatalogSizeBand,
  "mini" | "classic" | "grand"
>[] = ["under500", "mid500", "mid800", "over1200"];

/** Products per shop page — divisible by 2-col (mobile) and 3-col (xl). */
export const SHOP_PAGE_SIZE = 24;

export type CatalogQuery = {
  q?: string;
  /** Occasion slugs (OR). */
  categories?: string[];
  minPrice?: number;
  maxPrice?: number;
  sort?: CatalogSort;
  /** Colour moods from product.accent (OR). */
  accents?: string[];
  /** Bouquet finish styles matched from tags (OR). Rose removed — use flowers. */
  styles?: CatalogStyle[];
  /** Size bands approximated from price (OR). */
  sizes?: CatalogSizeBand[];
  /** CatalogAttribute flower slugs (OR). */
  flowers?: string[];
  /** CatalogAttribute color slugs (OR). */
  colors?: string[];
  /** CatalogAttribute style slugs (OR). */
  attrStyles?: string[];
  /** When set, apply city assortment (null list = all published). */
  cityProductIds?: string[] | null;
  /** Apply city/size prices after fetch. */
  cityId?: string;
  citySlug?: string;
  /** Product kind: bouquet | flower-basket | stand-* */
  productType?: string;
  /** 1-based page index for shop grid. */
  page?: number;
};

export function paginateCatalog<T>(
  items: T[],
  page: number | undefined,
  pageSize: number = SHOP_PAGE_SIZE,
) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize) || 1);
  const safePage = Math.min(Math.max(1, page || 1), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    total,
    pageSize,
  };
}

/** @deprecated singular accessors for older call sites — prefer plural arrays. */
export function catalogFirstCategory(query: CatalogQuery) {
  return query.categories?.[0];
}

export function parseCatalogSearchParams(input: {
  q?: string | string[];
  category?: string | string[];
  type?: string | string[];
  min?: string | string[];
  max?: string | string[];
  sort?: string | string[];
  accent?: string | string[];
  style?: string | string[];
  size?: string | string[];
  flower?: string | string[];
  color?: string | string[];
  attrStyle?: string | string[];
  page?: string | string[];
}): CatalogQuery {
  const one = (v?: string | string[]) =>
    typeof v === "string" ? v : Array.isArray(v) ? v[0] : undefined;

  const many = (v?: string | string[]) => {
    const parts = Array.isArray(v) ? v : v != null ? [v] : [];
    const out: string[] = [];
    for (const part of parts) {
      for (const piece of String(part).split(",")) {
        const t = piece.trim();
        if (t && !out.includes(t)) out.push(t);
      }
    }
    return out;
  };

  const q = one(input.q)?.trim() || undefined;
  const categories = many(input.category);
  const productType = one(input.type)?.trim() || undefined;
  const minRaw = one(input.min);
  const maxRaw = one(input.max);
  const sortRaw = one(input.sort);
  const pageRaw = one(input.page);
  const accents = many(input.accent);
  const styleRaw = many(input.style);
  const sizeRaw = many(input.size);
  const flowers = many(input.flower);
  const colors = many(input.color);
  const attrStyles = many(input.attrStyle);

  const minPrice = minRaw != null && minRaw !== "" ? Number(minRaw) : undefined;
  const maxPrice = maxRaw != null && maxRaw !== "" ? Number(maxRaw) : undefined;
  const pageNum = pageRaw != null && pageRaw !== "" ? Number(pageRaw) : 1;

  const sort =
    sortRaw === "price-asc" ||
    sortRaw === "price-desc" ||
    sortRaw === "newest" ||
    sortRaw === "featured"
      ? sortRaw
      : "featured";

  const styles = styleRaw.filter(
    (s): s is CatalogStyle =>
      s === "mix" ||
      s === "garden" ||
      s === "ribbon" ||
      s === "wrapped",
  );

  const sizes = sizeRaw
    .map((s) => {
      // Legacy size-as-price URLs → current presets
      if (s === "mini") return "under500";
      if (s === "classic") return "mid500";
      if (s === "grand") return "over1200";
      return s;
    })
    .filter(
      (s): s is (typeof CATALOG_PRICE_PRESETS)[number] =>
        s === "under500" ||
        s === "mid500" ||
        s === "mid800" ||
        s === "over1200",
    );

  return {
    q,
    categories: categories.length ? categories : undefined,
    productType,
    minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
    sort,
    accents: accents.length ? accents : undefined,
    styles: styles.length ? styles : undefined,
    sizes: sizes.length ? sizes : undefined,
    flowers: flowers.length ? flowers : undefined,
    colors: colors.length ? colors : undefined,
    attrStyles: attrStyles.length ? attrStyles : undefined,
    page:
      Number.isFinite(pageNum) && pageNum >= 1 ? Math.floor(pageNum) : 1,
  };
}

/**
 * Legacy tag-based `?style=` (mix/garden/ribbon/wrapped/rose) is retired.
 * - `rose` → merge into `flower=rose`
 * - all `style` values stripped (real styles use `attrStyle=`)
 * 308 in middleware so GSC consolidates old filtered URLs.
 */
export function rewriteLegacyShopStyleRose(
  searchParams: URLSearchParams,
): { changed: boolean; searchParams: URLSearchParams } {
  const next = new URLSearchParams(searchParams.toString());
  const styles = (next.get("style") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!styles.length) {
    return { changed: false, searchParams: next };
  }

  const hadRose = styles.some((s) => s.toLowerCase() === "rose");
  next.delete("style");

  if (hadRose) {
    const flowers = (next.get("flower") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!flowers.some((s) => s.toLowerCase() === "rose")) {
      flowers.push("rose");
    }
    next.set("flower", flowers.join(","));
  }

  return { changed: true, searchParams: next };
}

/** Build shop query-string from a CatalogQuery (multi values as comma lists). */
export function catalogQueryToSearchParams(
  query: CatalogQuery,
): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.categories?.length) {
    params.set("category", query.categories.join(","));
  }
  if (query.productType) params.set("type", query.productType);
  if (query.sort && query.sort !== "featured") params.set("sort", query.sort);
  if (query.sizes?.length) params.set("size", query.sizes.join(","));
  if (query.accents?.length) params.set("accent", query.accents.join(","));
  // Legacy tag `style=` is never emitted — real styles use attrStyle=.
  if (query.flowers?.length) params.set("flower", query.flowers.join(","));
  if (query.colors?.length) params.set("color", query.colors.join(","));
  if (query.attrStyles?.length) {
    params.set("attrStyle", query.attrStyles.join(","));
  }
  if (query.minPrice != null) params.set("min", String(query.minPrice));
  if (query.maxPrice != null) params.set("max", String(query.maxPrice));
  if (query.page != null && query.page > 1) {
    params.set("page", String(query.page));
  }
  return params;
}

/** Keep an explicitly chosen delivery city when following catalog page links. */
export function shopPaginationHref(
  locale: string,
  query: CatalogQuery,
  page: number,
  city?: string | string[],
): string {
  const filters = catalogQueryToSearchParams({
    ...query,
    page: undefined,
  });
  const params = new URLSearchParams();
  const rawCity = (Array.isArray(city) ? city[0] : city)?.trim().toLowerCase();
  if (rawCity && isCityQuerySlug(rawCity)) params.set("city", rawCity);
  filters.forEach((value, key) => params.set(key, value));
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return `/${locale}/shop${qs ? `?${qs}` : ""}`;
}
