/**
 * Studio repair for SF-0018: bump every guest star vote to 5★, then recompute.
 * Safe to re-run (no-op when all rated votes are already 5).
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
  const low = votes.filter((v) => (v.stars ?? 0) < 5);
  console.log(
    `SF-0018 ${product.sku || product.slug}: denorm ${product.ratingSum}/${product.ratingCount}, votes=[${votes.map((v) => v.stars).join(",")}]`,
  );

  if (low.length > 0) {
    const result = await prisma.productVote.updateMany({
      where: {
        productId: product.id,
        stars: { not: null, lt: 5 },
      },
      data: { stars: 5 },
    });
    console.log(`Bumped ${result.count} vote(s) to 5★`);
  } else {
    console.log("All rated votes already 5★");
  }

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
