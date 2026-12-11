/**
 * Simple Promotions — timed % off overlay on network Product prices.
 * Pure math: `@/lib/promotions-core` (safe for client components).
 * This module adds Prisma + unstable_cache (server only).
 */
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { SHOP_PROMOTIONS_TAG } from "@/lib/shop-cache";
import type { ActivePromotion } from "@/lib/promotions-core";

export {
  MAX_PROMO_PERCENT,
  applyPercentOff,
  promotionSpecificity,
  promotionMatches,
  pickPromotion,
  promoteNetworkPrice,
  categoryIdsOfProduct,
  type ActivePromotion,
  type PromotionMatchContext,
  type PromotedPrice,
} from "@/lib/promotions-core";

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
