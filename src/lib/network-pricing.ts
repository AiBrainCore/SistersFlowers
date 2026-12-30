/**
 * ONE BRAND — ONE PRICE
 * Authoritative network sell prices from Product columns only.
 * City overrides must never affect catalog / checkout charge.
 */
import {
  PRODUCT_SIZES,
  baseSizePrices,
  hasAnySizePrice,
  isProductSizeId,
  productUsesSizeLadder,
  syncListPrice,
  type ProductSizeId,
  type SizePriceMap,
} from "@/lib/product-sizes";

export type NetworkPricedProduct = {
  price: number;
  productType?: string | null;
  priceSm?: number | null;
  priceMd?: number | null;
  priceLg?: number | null;
  sizePrices?: SizePriceMap;
};

function sizeMapOf(product: NetworkPricedProduct): SizePriceMap {
  if (product.sizePrices) return product.sizePrices;
  return baseSizePrices(product);
}

/** Sizes with a positive network Sale — those are the only sellable sizes. */
export function offeredNetworkSizes(
  product: NetworkPricedProduct,
): ProductSizeId[] {
  if (!productUsesSizeLadder(product.productType)) return [];
  const map = sizeMapOf(product);
  return PRODUCT_SIZES.map((s) => s.id).filter((id) => {
    const v = map[id];
    return v != null && Number.isFinite(v) && v > 0;
  });
}

/**
 * Catalog / sort list price: min offered size, or fixed Product.price.
 * Never invents a size price from list price.
 */
export function getNetworkListPrice(product: NetworkPricedProduct): number {
  if (!productUsesSizeLadder(product.productType)) {
    return Math.max(0, Math.round(product.price || 0));
  }
  const map = sizeMapOf(product);
  if (!hasAnySizePrice(map)) {
    return Math.max(0, Math.round(product.price || 0));
  }
  return syncListPrice(map, product.price || 0);
}

/**
 * Exact sell price for a cart/checkout line.
 * - Fixed product: Product.price (must be > 0).
 * - Sized product: requires a sellable size; returns null if missing/invalid.
 * Does not fall back from L → min size or list price.
 */
export function getNetworkSellPrice(
  product: NetworkPricedProduct,
  size?: string | null,
): number | null {
  if (!productUsesSizeLadder(product.productType)) {
    const p = Math.round(product.price || 0);
    return p > 0 ? p : null;
  }

  if (!size || !isProductSizeId(size)) return null;

  const map = sizeMapOf(product);
  const raw = map[size];
  if (raw == null || !Number.isFinite(raw) || raw <= 0) return null;
  return Math.round(raw);
}

/**
 * Public product landing selection: honor a sellable URL variant (e.g. Merchant
 * Center), otherwise select the same lowest offered price shown on catalog cards.
 * Do not change defaultNetworkSize: assisted selling still prefers Medium.
 */
export function landingNetworkSize(
  product: NetworkPricedProduct,
  requestedSize?: string | string[] | null,
): ProductSizeId | null {
  const sizes = offeredNetworkSizes(product);
  if (
    typeof requestedSize === "string" &&
    isProductSizeId(requestedSize) &&
    sizes.includes(requestedSize)
  ) {
    return requestedSize;
  }
  let cheapest: ProductSizeId | null = null;
  let cheapestPrice = Infinity;
  for (const size of sizes) {
    const price = getNetworkSellPrice(product, size);
    if (price !== null && price < cheapestPrice) {
      cheapest = size;
      cheapestPrice = price;
    }
  }
  return cheapest;
}

/** Match the price of the initially selected public product variant. */
export function landingNetworkPrice(
  product: NetworkPricedProduct,
  requestedSize?: string | string[] | null,
): number {
  const size = landingNetworkSize(product, requestedSize);
  return getNetworkSellPrice(product, size) ?? getNetworkListPrice(product);
}

export function defaultNetworkSize(
  product: NetworkPricedProduct,
): ProductSizeId | null {
  const sizes = offeredNetworkSizes(product);
  if (!sizes.length) return null;
  if (sizes.includes("md")) return "md";
  return sizes[0] ?? null;
}
