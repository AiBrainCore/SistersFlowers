import { prisma } from "@/lib/db";
import { requireAnimationStudioEnabled } from "./settings";

/** CMS-facing dashboard metrics — not an AI generation control panel. */
export async function getStudioDashboard() {
  await requireAnimationStudioEnabled();

  const [
    seriesCount,
    seasonCount,
    episodeCount,
    characterCount,
    publishedEpisodes,
    readyEpisodes,
    draftEpisodes,
    archivedEpisodes,
    assetAgg,
    recentImports,
    recentPublished,
    recentAssets,
  ] = await Promise.all([
    prisma.animSeries.count(),
    prisma.animSeason.count(),
    prisma.animEpisode.count(),
    prisma.animCharacter.count(),
    prisma.animEpisode.count({ where: { publishStatus: "published" } }),
    prisma.animEpisode.count({ where: { publishStatus: "ready" } }),
    prisma.animEpisode.count({ where: { publishStatus: "draft" } }),
    prisma.animEpisode.count({ where: { publishStatus: "archived" } }),
    prisma.animAsset.aggregate({ _sum: { byteSize: true }, _count: true }),
    prisma.animProductionPackageImport.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        status: true,
        createdAt: true,
        episodeId: true,
        seriesId: true,
        packageKey: true,
      },
    }),
    prisma.animEpisode.findMany({
      where: { publishStatus: "published" },
      orderBy: { publishedAt: "desc" },
      take: 5,
      select: {
        id: true,
        number: true,
        titleEn: true,
        titleVi: true,
        titleRu: true,
        titleKo: true,
        titleZh: true,
        publishedAt: true,
        season: { select: { number: true, series: { select: { id: true, slug: true, titleEn: true } } } },
      },
    }),
    prisma.animAsset.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, kind: true, mimeType: true, byteSize: true, createdAt: true, seriesId: true, episodeId: true },
    }),
  ]);

  const spent = await prisma.animBudgetReservation.aggregate({
    where: { status: "captured" },
    _sum: { amountMicros: true },
  });

  return {
    seriesCount,
    seasonCount,
    episodeCount,
    characterCount,
    publishedEpisodes,
    readyEpisodes,
    draftEpisodes,
    archivedEpisodes,
    approvedWithMaster: await prisma.animEpisode.count({
      where: { masterVideoAssetId: { not: "" }, publishStatus: { in: ["ready", "published"] } },
    }),
    assetCount: assetAgg._count,
    storageBytes: Number(assetAgg._sum.byteSize || 0),
    productionSpendMicros: spent._sum.amountMicros || BigInt(0),
    recentImports,
    recentPublished,
    recentAssets,
  };
}
