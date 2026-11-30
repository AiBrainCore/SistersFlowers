/**
 * One-shot repair: accidental 4★ on SF-0018 → 5★, then recompute denormalized totals.
 * Safe to re-run (no-op when no 4★ votes remain).
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const product = await prisma.product.findFirst({
    where: {
      OR: [
        { sku: { equals: "SF-0018", mode: "insensitive" } },
        { slug: "bouquet-img-0018" },
      ],
    },
    select: {
      id: true,
      sku: true,
      slug: true,
      ratingSum: true,
      ratingCount: true,
    },
  });
  if (!product) {
    console.log("SF-0018 not found — skip rating repair");
    return;
  }

  const votes = await prisma.productVote.findMany({
    where: { productId: product.id, stars: { not: null } },
    select: { id: true, stars: true, visitorKey: true },
    orderBy: { updatedAt: "desc" },
  });
  const fours = votes.filter((v) => v.stars === 4);
  console.log(
    `SF-0018 ${product.sku || product.slug}: denorm ${product.ratingSum}/${product.ratingCount}, votes=[${votes.map((v) => v.stars).join(",")}]`,
  );

  if (fours.length === 0) {
    // Still recompute in case denormalized fields drifted from vote rows.
    await recompute(product.id);
    console.log("No 4★ votes — recomputed only");
    return;
  }

  // Guest asked to treat the accidental 4 as a 5 (typically the latest 4★).
  const target = fours[0];
  await prisma.productVote.update({
    where: { id: target.id },
    data: { stars: 5 },
  });
  console.log(`Updated vote ${target.id} (visitor ${target.visitorKey.slice(0, 8)}…) 4 → 5`);

  await recompute(product.id);
}

async function recompute(productId) {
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
  const avg =
    ratingCount > 0
      ? Math.ceil((ratingSum / ratingCount) * 10 - 1e-9) / 10
      : null;
  console.log(`Recomputed: sum=${ratingSum} count=${ratingCount} avg=${avg}`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
