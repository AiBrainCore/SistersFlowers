/**
 * Near-identical catalog photos that were imported twice.
 * Dropped slug → kept slug (308 in middleware).
 * Keep in sync with scripts/data/visual-duplicate-pairs.json
 */
export const PRODUCT_SLUG_REDIRECTS: Record<string, string> = {
  "basket-img-0950-2": "basket-img-0950",
  "basket-img-6177": "basket-img-0978",
  "basket-img-1049": "basket-img-1032",
  "bouquet-img-8873": "bouquet-img-1289",
  "bouquet-img-8755": "bouquet-img-1290",
  "bouquet-img-8330": "bouquet-img-1298",
  "bouquet-img-8241": "bouquet-img-1305",
  "bouquet-img-6112": "bouquet-img-1327",
  "stand-congrats-img-9047": "stand-congrats-img-8691",
  "stand-funeral-img-1831": "stand-funeral-img-1825",
  "stand-funeral-img-1830": "stand-funeral-img-1829",
  "stand-funeral-img-1857": "stand-funeral-img-1839",
};

export function rewriteDuplicateProductSlug(slug: string): string | null {
  return PRODUCT_SLUG_REDIRECTS[slug] || null;
}
