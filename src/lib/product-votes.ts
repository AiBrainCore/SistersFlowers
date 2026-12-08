import { cookies } from "next/headers";
import { prisma } from "@/lib/db";

export const VOTE_COOKIE = "sf_vote";

export type ProductEngagement = {
  likeCount: number;
  ratingCount: number;
  ratingAverage: number | null;
  liked: boolean;
  myStars: number | null;
};

/** Average rounded UP to one decimal (4.75 → 4.8, 4.01 → 4.1). */
export function averageFromSums(ratingSum: number, ratingCount: number) {
  if (ratingCount <= 0) return null;
  // Subtract a tiny epsilon so exact tenths (e.g. 4.0) stay put under Math.ceil.
  return Math.ceil((ratingSum / ratingCount) * 10 - 1e-9) / 10;
}

export function engagementFromProduct(
  product: {
    likeCount?: number | null;
    ratingSum?: number | null;
    ratingCount?: number | null;
  },
  vote?: { liked: boolean; stars: number | null } | null,
): ProductEngagement {
  const ratingCount = product.ratingCount ?? 0;
  const ratingSum = product.ratingSum ?? 0;
  return {
    likeCount: product.likeCount ?? 0,
    ratingCount,
    ratingAverage: averageFromSums(ratingSum, ratingCount),
    liked: Boolean(vote?.liked),
    myStars: vote?.stars ?? null,
  };
}

export async function readVisitorKey(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(VOTE_COOKIE)?.value?.trim() || "";
  if (/^[a-zA-Z0-9_-]{8,64}$/.test(raw)) return raw;
  return null;
}

export function newVisitorKey() {
  return crypto.randomUUID().replace(/-/g, "");
}

export async function recomputeProductEngagement(productId: string) {
  const [likes, rated] = await Promise.all([
    prisma.productVote.count({ where: { productId, liked: true } }),
    prisma.productVote.aggregate({
      where: { productId, stars: { not: null } },
      _sum: { stars: true },
      _count: { stars: true },
    }),
  ]);
  const ratingSum = rated._sum.stars ?? 0;
  const ratingCount = rated._count.stars ?? 0;
  await prisma.product.update({
    where: { id: productId },
    data: { likeCount: likes, ratingSum, ratingCount },
  });
  return {
    likeCount: likes,
    ratingSum,
    ratingCount,
    ratingAverage: averageFromSums(ratingSum, ratingCount),
  };
}

export async function toggleProductLike(opts: {
  productId: string;
  visitorKey: string;
}) {
  const existing = await prisma.productVote.findUnique({
    where: {
      productId_visitorKey: {
        productId: opts.productId,
        visitorKey: opts.visitorKey,
      },
    },
  });
  const liked = !existing?.liked;
  await prisma.productVote.upsert({
    where: {
      productId_visitorKey: {
        productId: opts.productId,
        visitorKey: opts.visitorKey,
      },
    },
    create: {
      productId: opts.productId,
      visitorKey: opts.visitorKey,
      liked,
      stars: null,
    },
    update: { liked },
  });
  const stats = await recomputeProductEngagement(opts.productId);
  return { ...stats, liked, myStars: existing?.stars ?? null };
}

export async function rateProduct(opts: {
  productId: string;
  visitorKey: string;
  stars: number;
}) {
  const stars = Math.round(opts.stars);
  if (stars < 1 || stars > 5) {
    throw new Error("Stars must be 1–5");
  }
  const existing = await prisma.productVote.findUnique({
    where: {
      productId_visitorKey: {
        productId: opts.productId,
        visitorKey: opts.visitorKey,
      },
    },
  });
  await prisma.productVote.upsert({
    where: {
      productId_visitorKey: {
        productId: opts.productId,
        visitorKey: opts.visitorKey,
      },
    },
    create: {
      productId: opts.productId,
      visitorKey: opts.visitorKey,
      liked: false,
      stars,
    },
    update: { stars },
  });
  const stats = await recomputeProductEngagement(opts.productId);
  return {
    ...stats,
    liked: Boolean(existing?.liked),
    myStars: stars,
  };
}

export async function getVisitorVote(productId: string, visitorKey: string | null) {
  if (!visitorKey) return null;
  return prisma.productVote.findUnique({
    where: {
      productId_visitorKey: { productId, visitorKey },
    },
    select: { liked: true, stars: true },
  });
}

/** Batch visitor votes for catalog cards (one query). */
export async function getVisitorVotesMap(
  productIds: string[],
  visitorKey: string | null,
): Promise<Map<string, { liked: boolean; stars: number | null }>> {
  const map = new Map<string, { liked: boolean; stars: number | null }>();
  if (!visitorKey || productIds.length === 0) return map;
  const rows = await prisma.productVote.findMany({
    where: {
      visitorKey,
      productId: { in: productIds },
    },
    select: { productId: true, liked: true, stars: true },
  });
  for (const row of rows) {
    map.set(row.productId, { liked: row.liked, stars: row.stars });
  }
  return map;
}
