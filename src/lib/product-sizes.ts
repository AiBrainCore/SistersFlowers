/** Bouquet size tiers sold in the shop (same photo/name, different price). */
export const PRODUCT_SIZES = [
  {
    id: "sm",
    labelEn: "Small",
    labelVi: "Nhỏ",
    labelRu: "Маленький",
    labelKo: "스몰",
    labelZh: "小号",
    short: "S",
  },
  {
    id: "md",
    labelEn: "Medium",
    labelVi: "Vừa",
    labelRu: "Средний",
    labelKo: "미디엄",
    labelZh: "中号",
    short: "M",
  },
  {
    id: "lg",
    labelEn: "Large",
    labelVi: "Lớn",
    labelRu: "Большой",
    labelKo: "라지",
    labelZh: "大号",
    short: "L",
  },
] as const;

/**
 * Only wrapped bouquets use the S/M/L ladder today.
 * Baskets / stands are sold as a single fixed size+price.
 */
export function productUsesSizeLadder(productType?: string | null) {
  const type = productType || "bouquet";
  return type === "bouquet" || type === "christmas-tree";
}

/** Default studio size ladder (VND) — bouquets only. */
export const DEFAULT_SIZE_PRICES = {
  sm: 450_000,
  md: 600_000,
  lg: 850_000,
} as const;

/** Default fixed list prices (VND) for single-size product types. */
export const DEFAULT_FIXED_PRICES = {
  "flower-basket": 600_000,
  "stand-tray": 800_000,
  "stand-congrats": 800_000,
  "stand-funeral": 800_000,
} as const;

export function defaultFixedPriceForType(productType?: string | null) {
  const key = (productType || "") as keyof typeof DEFAULT_FIXED_PRICES;
  return DEFAULT_FIXED_PRICES[key] ?? 600_000;
}

export type ProductSizeId = (typeof PRODUCT_SIZES)[number]["id"];

/** Includes legacy `grand` (XL) for DB reads; not offered in shop. */
export type SizePriceMap = Partial<
  Record<ProductSizeId | "grand", number | null>
>;

export function isProductSizeId(value: string): value is ProductSizeId {
  return PRODUCT_SIZES.some((s) => s.id === value);
}

export function sizeLabel(
  size: ProductSizeId | "grand",
  locale: string,
): string {
  if (size === "grand") {
    if (locale === "vi") return "Grand / XL";
    if (locale === "ru") return "Гранд / XL";
    if (locale === "ko") return "그랜드 / XL";
    if (locale === "zh") return "特大 / XL";
    return "Grand / XL";
  }
  const row = PRODUCT_SIZES.find((s) => s.id === size);
  if (!row) return size;
  if (locale === "vi") return row.labelVi;
  if (locale === "ru") return row.labelRu;
  if (locale === "ko") return row.labelKo;
  if (locale === "zh") return row.labelZh;
  return row.labelEn;
}

/** Network base size prices from product columns. */
export function baseSizePrices(input: {
  priceSm?: number | null;
  priceMd?: number | null;
  priceLg?: number | null;
  priceGrand?: number | null;
}): SizePriceMap {
  return {
    sm: input.priceSm ?? null,
    md: input.priceMd ?? null,
    lg: input.priceLg ?? null,
    grand: input.priceGrand ?? null,
  };
}

export function citySizePrices(input: {
  priceSm?: number | null;
  priceMd?: number | null;
  priceLg?: number | null;
  priceGrand?: number | null;
}): SizePriceMap {
  return baseSizePrices(input);
}

export function hasAnySizePrice(map: SizePriceMap | undefined): boolean {
  if (!map) return false;
  return PRODUCT_SIZES.some((s) => {
    const v = map[s.id];
    return v != null && Number.isFinite(v) && v > 0;
  });
}

/** Offered sizes for a city (city override wins; else base). XL/grand never offered. */
export function offeredSizes(
  base: SizePriceMap | undefined,
  city: SizePriceMap | undefined,
): ProductSizeId[] {
  return PRODUCT_SIZES.map((s) => s.id).filter((id) => {
    const cityPrice = city?.[id];
    if (cityPrice != null && cityPrice > 0) return true;
    const basePrice = base?.[id];
    return basePrice != null && basePrice > 0;
  });
}

export function resolveSizePrice(
  size: ProductSizeId,
  base: SizePriceMap | undefined,
  city: SizePriceMap | undefined,
  fallbackPrice: number,
): number {
  const cityPrice = city?.[size];
  if (cityPrice != null && cityPrice > 0) return cityPrice;
  const basePrice = base?.[size];
  if (basePrice != null && basePrice > 0) return basePrice;
  return fallbackPrice;
}

/** Lowest offered size price for cards ("from …"); else fallback. */
export function minOfferedPrice(
  base: SizePriceMap | undefined,
  city: SizePriceMap | undefined,
  fallbackPrice: number,
): number {
  const sizes = offeredSizes(base, city);
  if (!sizes.length) return fallbackPrice;
  return Math.min(
    ...sizes.map((size) => resolveSizePrice(size, base, city, fallbackPrice)),
  );
}

/** Prefer Medium, else first offered, for default PDP selection. */
export function defaultSize(
  base: SizePriceMap | undefined,
  city: SizePriceMap | undefined,
): ProductSizeId | null {
  const sizes = offeredSizes(base, city);
  if (!sizes.length) return null;
  if (sizes.includes("md")) return "md";
  return sizes[0] ?? null;
}

/** Sync Product.price for sorting/filters when size matrix is set. */
export function syncListPrice(
  base: SizePriceMap,
  legacyPrice: number,
): number {
  if (!hasAnySizePrice(base)) return legacyPrice;
  return minOfferedPrice(base, undefined, legacyPrice);
}

/** Network compare-at (“was”) prices from product columns. */
export function baseCompareAtPrices(input: {
  compareAtSm?: number | null;
  compareAtMd?: number | null;
  compareAtLg?: number | null;
  compareAtGrand?: number | null;
}): SizePriceMap {
  return {
    sm: input.compareAtSm ?? null,
    md: input.compareAtMd ?? null,
    lg: input.compareAtLg ?? null,
    grand: input.compareAtGrand ?? null,
  };
}

export function resolveCompareAt(
  size: ProductSizeId | null | undefined,
  compareAts: SizePriceMap | undefined,
  fallbackCompareAt?: number | null,
): number | null {
  if (size) {
    const sized = compareAts?.[size];
    if (sized != null && sized > 0) return sized;
  }
  if (fallbackCompareAt != null && fallbackCompareAt > 0) {
    return fallbackCompareAt;
  }
  return null;
}

/** Dual-price / strikethrough only when Regular is strictly above Sale. */
export function isOnSale(price: number, compareAt: number | null | undefined) {
  return compareAt != null && compareAt > price && price > 0;
}

/** Keep Regular when set; otherwise copy Sale so baseline is always filled. */
export function fillCompareAtFromSale(
  sale: number | null | undefined,
  compareAt: number | null | undefined,
): number | null {
  if (compareAt != null && compareAt > 0) return compareAt;
  if (sale != null && sale > 0) return sale;
  return null;
}

export function fillCompareAtsFromSales(
  sales: SizePriceMap,
  compareAts: SizePriceMap,
): SizePriceMap {
  return {
    sm: fillCompareAtFromSale(sales.sm, compareAts.sm),
    md: fillCompareAtFromSale(sales.md, compareAts.md),
    lg: fillCompareAtFromSale(sales.lg, compareAts.lg),
    grand: fillCompareAtFromSale(sales.grand, compareAts.grand),
  };
}

/** Compare-at paired with the lowest current size price (for cards). */
export function minPriceCompareAt(
  base: SizePriceMap | undefined,
  city: SizePriceMap | undefined,
  compareAts: SizePriceMap | undefined,
  fallbackPrice: number,
  fallbackCompareAt?: number | null,
): { price: number; compareAt: number | null } {
  const sizes = offeredSizes(base, city);
  if (!sizes.length) {
    return {
      price: fallbackPrice,
      compareAt: resolveCompareAt(null, compareAts, fallbackCompareAt),
    };
  }
  let bestSize = sizes[0]!;
  let bestPrice = resolveSizePrice(bestSize, base, city, fallbackPrice);
  for (const size of sizes.slice(1)) {
    const price = resolveSizePrice(size, base, city, fallbackPrice);
    if (price < bestPrice) {
      bestPrice = price;
      bestSize = size;
    }
  }
  return {
    price: bestPrice,
    compareAt: resolveCompareAt(bestSize, compareAts, fallbackCompareAt),
  };
}

/** Round VND amounts to nearest 1 000. */
export function roundVnd(amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(1000, Math.round(amount / 1000) * 1000);
}
