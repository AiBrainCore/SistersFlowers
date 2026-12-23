export const RELATED_POOL_MIN = 15;
export const RELATED_POOL_MAX = 20;
export const RELATED_SHOW = 4;

export type RelatedSignals = {
  slug: string;
  sku?: string | null;
  productType?: string | null;
  price: number;
  accent?: string | null;
  categorySlugs: string[];
  flowerSlugs: string[];
  colorSlugs: string[];
  ratingSum?: number | null;
  ratingCount?: number | null;
};

function overlap(left: string[], right: string[]) {
  if (!left.length || !right.length) return 0;
  const set = new Set(left);
  return right.filter((item) => set.has(item)).length;
}

function priceScore(seedPrice: number, candidatePrice: number) {
  if (!(seedPrice > 0) || !(candidatePrice > 0)) return 0;
  const gap = Math.abs(candidatePrice - seedPrice) / seedPrice;
  return Math.max(0, 18 - gap * 36);
}

function ratingScore(product: RelatedSignals) {
  const count = product.ratingCount || 0;
  if (count <= 0) return 0;
  const average = (product.ratingSum || 0) / count;
  return Math.min(3, average * 0.6);
}

/** Higher is a closer match on type, flowers, color, occasion, and price. */
export function scoreRelatedProduct(seed: RelatedSignals, candidate: RelatedSignals) {
  let score = 0;
  if (seed.productType && candidate.productType === seed.productType) score += 40;
  score += Math.min(2, overlap(seed.flowerSlugs, candidate.flowerSlugs)) * 12;
  score += Math.min(2, overlap(seed.colorSlugs, candidate.colorSlugs)) * 10;
  score += Math.min(2, overlap(seed.categorySlugs, candidate.categorySlugs)) * 8;
  if (seed.accent && candidate.accent && seed.accent === candidate.accent) score += 4;
  score += priceScore(seed.price, candidate.price);
  score += ratingScore(candidate);
  return score;
}

function sameProduct(seed: RelatedSignals, candidate: RelatedSignals) {
  if (candidate.slug === seed.slug) return true;
  const seedSku = seed.sku?.trim().toUpperCase();
  const candidateSku = candidate.sku?.trim().toUpperCase();
  return Boolean(seedSku && candidateSku && seedSku === candidateSku);
}

/** Best unique matches, capped at 15–20. The current product and duplicate SKUs stay out. */
export function rankRelatedPool<T extends RelatedSignals>(
  seed: RelatedSignals,
  candidates: T[],
  poolSize = 18,
): T[] {
  const size = Math.max(RELATED_POOL_MIN, Math.min(RELATED_POOL_MAX, poolSize));
  const seenSlug = new Set<string>();
  const seenSku = new Set<string>();
  const unique: T[] = [];
  for (const candidate of candidates) {
    if (sameProduct(seed, candidate)) continue;
    if (seenSlug.has(candidate.slug)) continue;
    const sku = candidate.sku?.trim().toUpperCase();
    if (sku && seenSku.has(sku)) continue;
    seenSlug.add(candidate.slug);
    if (sku) seenSku.add(sku);
    unique.push(candidate);
  }
  unique.sort((left, right) => {
    const delta = scoreRelatedProduct(seed, right) - scoreRelatedProduct(seed, left);
    if (delta !== 0) return delta;
    return left.slug.localeCompare(right.slug);
  });
  return unique.slice(0, Math.min(size, unique.length));
}

/**
 * Show `take` products from the ranked pool.
 * A new offset, such as a page refresh, slides the window so the row is not fixed.
 */
export function rotateRelatedPick<T>(pool: T[], take: number, offset: number): T[] {
  const count = Math.max(1, take);
  if (pool.length <= count) return pool.slice();
  const span = pool.length - count + 1;
  const start = ((Math.trunc(offset) % span) + span) % span;
  return pool.slice(start, start + count);
}

export function relatedRotationOffset(now = Date.now()) {
  return Math.floor(now / 1000);
}
