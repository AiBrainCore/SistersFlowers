import { revalidateTag } from "next/cache";

/** Tags for short-lived shop catalog caches (see listShopCatalogPage). */
export const SHOP_CATALOG_TAG = "shop-catalog";
export const SHOP_CATEGORIES_TAG = "shop-categories";
export const SHOP_ATTRS_TAG = "shop-attrs";

/**
 * Call from admin product/category mutations after writes.
 * Prices and availability must not SWR — expire immediately so the next shop
 * request does not keep serving pre-raise city/base prices.
 */
export function bumpShopCatalogCache(productSlug?: string) {
  revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
  revalidateTag(SHOP_CATEGORIES_TAG, { expire: 0 });
  revalidateTag(SHOP_ATTRS_TAG, { expire: 0 });
  if (productSlug) {
    revalidateTag(`product:${productSlug}`, { expire: 0 });
  }
}
