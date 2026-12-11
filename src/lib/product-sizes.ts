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

export type SizePriceMap = Partial<Record<ProductSizeId, number | null>>;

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
}): SizePriceMap {
  return {
    sm: input.priceSm ?? null,
    md: input.priceMd ?? null,
    lg: input.priceLg ?? null,
  };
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

/** Dual-price / strikethrough only when Regular is strictly above Sale. */
export function isOnSale(price: number, compareAt: number | null | undefined) {
  return compareAt != null && compareAt > price && price > 0;
}

/** Round VND amounts to nearest 1 000. */
export function roundVnd(amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(1000, Math.round(amount / 1000) * 1000);
}
