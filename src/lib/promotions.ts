/**
 * Simple Promotions — timed % off overlay on network Product prices.
 * No stacking, no coupons. Winner = most specific scope, then highest %.
 */
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { roundVnd } from "@/lib/product-sizes";
import { SHOP_PROMOTIONS_TAG } from "@/lib/shop-cache";

export const MAX_PROMO_PERCENT = 70;

export type ActivePromotion = {
  id: string;
  name: string;
  percentOff: number;
  startsAt: Date;
  endsAt: Date;
  cityId: string | null;
  categoryId: string | null;
  productIds: string[];
};

export type PromotionMatchContext = {
  productId: string;
  categoryIds: string[];
  cityId?: string | null;
};

export type PromotedPrice = {
  price: number;
  compareAt: number | null;
  promotionId: string | null;
  percentOff: number | null;
};

/** Discount network price; compareAt = was-price (network). */
export function applyPercentOff(
  listPrice: number,
  percentOff: number,
): { price: number; compareAt: number } {
  const compareAt = Math.max(0, Math.round(listPrice));
  if (!(compareAt > 0) || !(percentOff > 0)) {
    return { price: compareAt, compareAt };
  }
  const capped = Math.min(MAX_PROMO_PERCENT, Math.round(percentOff));
  let price = roundVnd((compareAt * (100 - capped)) / 100);
  if (price >= compareAt) {
    const stepped = compareAt - 1000;
    // Tiny list prices can't show a VND-rounded discount — leave as-is.
    if (stepped <= 0) return { price: compareAt, compareAt };
    price = stepped;
  }
  return { price, compareAt };
}

export function promotionSpecificity(promo: ActivePromotion): number {
  let score = 0;
  if (promo.productIds.length > 0) score += 300;
  if (promo.categoryId) score += 200;
  if (promo.cityId) score += 100;
  return score;
}

export function promotionMatches(
  promo: ActivePromotion,
  ctx: PromotionMatchContext,
): boolean {
  if (promo.cityId && promo.cityId !== ctx.cityId) return false;
  if (promo.categoryId && !ctx.categoryIds.includes(promo.categoryId)) {
    return false;
  }
  if (
    promo.productIds.length > 0 &&
    !promo.productIds.includes(ctx.productId)
  ) {
    return false;
  }
  return true;
}

/** Single winner — no stacking. */
export function pickPromotion(
  promos: ActivePromotion[],
  ctx: PromotionMatchContext,
): ActivePromotion | null {
  const matches = promos.filter((p) => promotionMatches(p, ctx));
  if (!matches.length) return null;
  matches.sort((a, b) => {
    const spec = promotionSpecificity(b) - promotionSpecificity(a);
    if (spec !== 0) return spec;
    return b.percentOff - a.percentOff;
  });
  return matches[0] ?? null;
}

export function promoteNetworkPrice(
  listPrice: number,
  promo: ActivePromotion | null,
): PromotedPrice {
  if (!promo || !(listPrice > 0)) {
    return {
      price: Math.max(0, Math.round(listPrice || 0)),
      compareAt: null,
      promotionId: null,
      percentOff: null,
    };
  }
  const { price, compareAt } = applyPercentOff(listPrice, promo.percentOff);
  return {
    price,
    compareAt: compareAt > price ? compareAt : null,
    promotionId: promo.id,
    percentOff: promo.percentOff,
  };
}

function mapRow(row: {
  id: string;
  name: string;
  percentOff: number;
  startsAt: Date;
  endsAt: Date;
  cityId: string | null;
  categoryId: string | null;
  products: { productId: string }[];
}): ActivePromotion {
  return {
    id: row.id,
    name: row.name,
    percentOff: row.percentOff,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    cityId: row.cityId,
    categoryId: row.categoryId,
    productIds: row.products.map((p) => p.productId),
  };
}

async function listActivePromotionsUncached(
  at: Date,
): Promise<ActivePromotion[]> {
  const rows = await prisma.promotion.findMany({
    where: {
      active: true,
      startsAt: { lte: at },
      endsAt: { gte: at },
    },
    include: { products: { select: { productId: true } } },
    orderBy: { percentOff: "desc" },
  });
  return rows.map(mapRow);
}

/** Active window promotions (caller Date; typically “now”). Cached ~60s. */
export async function listActivePromotions(
  at: Date = new Date(),
): Promise<ActivePromotion[]> {
  // Bucket by minute so cache key moves with the clock near start/end.
  const bucket = Math.floor(at.getTime() / 60_000);
  return unstable_cache(
    () => listActivePromotionsUncached(new Date(bucket * 60_000)),
    ["active-promotions", String(bucket)],
    { revalidate: 60, tags: [SHOP_PROMOTIONS_TAG] },
  )();
}

export async function listAllPromotionsAdmin() {
  return prisma.promotion.findMany({
    include: {
      city: { select: { id: true, slug: true, nameEn: true, nameVi: true } },
      category: {
        select: { id: true, slug: true, nameEn: true, nameVi: true },
      },
      products: {
        include: {
          product: { select: { id: true, slug: true, sku: true, nameEn: true } },
        },
      },
    },
    orderBy: [{ active: "desc" }, { startsAt: "desc" }],
  });
}

export function categoryIdsOfProduct(product: {
  categories?: { id?: string; slug?: string }[] | null;
}): string[] {
  const cats = product.categories || [];
  return cats
    .map((c) => c.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
}
