/**
 * Physical gifts & partner vouchers stay in admin/DB so the theme can keep
 * developing — but they stay off the storefront until stocked.
 *
 * When inventory / a real partner deal is ready:
 * 1. Remove the slug (or builder id) from the set below
 * 2. Ensure Addon.active (or builder option active) is on in admin
 *
 * Handwritten card is a service (no stock) and is not listed here.
 */
export const STOREFRONT_HIDDEN_ADDON_SLUGS = new Set([
  "mini-teddy",
  "chocolate-box",
  "spa-massage-dalat",
  "hotel-night-upgrade",
  "car-rental-day",
]);

/** Custom-bouquet builder option ids kept off until stocked. */
export const BUILDER_HIDDEN_ADDON_IDS = new Set([
  "teddy",
  "chocolate",
  "balloon",
]);

/** Escape hatch for staging / soft launch of gifts without a code change. */
export function storefrontSellsHiddenAddons(): boolean {
  return process.env.STOREFRONT_SELL_GIFT_ADDONS === "1";
}

export function isStorefrontAddonSlugVisible(slug: string): boolean {
  if (storefrontSellsHiddenAddons()) return true;
  return !STOREFRONT_HIDDEN_ADDON_SLUGS.has(slug);
}

export function isBuilderAddonIdVisible(id: string): boolean {
  if (storefrontSellsHiddenAddons()) return true;
  return !BUILDER_HIDDEN_ADDON_IDS.has(id);
}
