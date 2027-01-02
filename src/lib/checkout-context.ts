/** Explicit checkout URL prevents a prefetched RSC for the other branch from being reused. */
export function checkoutHref(locale: string, citySlug: string): string {
  return `/${locale}/checkout?city=${encodeURIComponent(citySlug)}`;
}

/** Seller, delivery configuration and selected city must be the same before checkout. */
export function checkoutContextMatches(
  serverCity: string,
  selectedCity: string,
  sellerCity: string | null | undefined,
): boolean {
  return Boolean(serverCity && serverCity === selectedCity && sellerCity === serverCity);
}

/** These stores are owned by separate legal entities, not interchangeable aliases. */
export function sellerSlugMatchesCity(
  citySlug: string | null | undefined,
  sellerSlug: string | null | undefined,
): boolean {
  if (!citySlug || !sellerSlug) return false;
  if (citySlug === "danang") return sellerSlug === "tnhh-da-nang";
  if (citySlug === "dalat") return sellerSlug === "hkd-da-lat";
  return true;
}
