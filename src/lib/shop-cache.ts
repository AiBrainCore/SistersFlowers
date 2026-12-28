import { revalidatePath, revalidateTag } from "next/cache";

/** Tags for short-lived shop catalog caches (see listShopCatalogPage). */
export const SHOP_CATALOG_TAG = "shop-catalog";
export const SHOP_CATEGORIES_TAG = "shop-categories";
export const SHOP_ATTRS_TAG = "shop-attrs";
export const SHOP_PROMOTIONS_TAG = "shop-promotions";

/**
 * Call from admin product/category mutations after writes.
 * Prices must not SWR — expire immediately so the next shop request is fresh.
 */
export function bumpShopCatalogCache(productSlug?: string) {
  revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
  revalidateTag(SHOP_CATEGORIES_TAG, { expire: 0 });
  revalidateTag(SHOP_ATTRS_TAG, { expire: 0 });
  if (productSlug) {
    revalidateTag(`product:${productSlug}`, { expire: 0 });
  }
  revalidatePath("/feeds/google-merchant.xml");
  revalidatePath("/feeds/google-merchant.txt");
  revalidatePath("/feeds/google-local-inventory.xml");
  revalidatePath("/feeds/google-local-inventory.txt");
}

/** Call after promotion create/update/delete. */
export function bumpPromotionsCache() {
  revalidateTag(SHOP_PROMOTIONS_TAG, { expire: 0 });
  // Catalog cards may show sale badges from promos.
  revalidateTag(SHOP_CATALOG_TAG, { expire: 0 });
  revalidatePath("/feeds/google-merchant.xml");
  revalidatePath("/feeds/google-merchant.txt");
  revalidatePath("/feeds/google-local-inventory.xml");
  revalidatePath("/feeds/google-local-inventory.txt");
}
