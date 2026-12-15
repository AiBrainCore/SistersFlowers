import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";

export const PUBLISH_STATUSES = ["draft", "ready", "published", "archived"] as const;
export type PublishStatus = (typeof PUBLISH_STATUSES)[number];

function assertPublishStatus(value: string): asserts value is PublishStatus {
  if (!PUBLISH_STATUSES.includes(value as PublishStatus)) {
    throw new AnimationStudioError("invalid_publish_status");
  }
}

async function requireEpisode(episodeId: string) {
  const episode = await prisma.animEpisode.findUnique({
    where: { id: episodeId },
    include: {
      season: { include: { series: true } },
      parts: { orderBy: { number: "asc" } },
    },
  });
  if (!episode) throw new AnimationStudioError("not_found");
  return episode;
}

/** Mark an episode ready for owner review. Does not publish publicly. */
export async function markEpisodeReady(episodeId: string) {
  await requireAnimationStudioEnabled();
  const episode = await requireEpisode(episodeId);
  if (!episode.masterVideoAssetId) throw new AnimationStudioError("master_video_required");
  return prisma.animEpisode.update({
    where: { id: episodeId },
    data: { publishStatus: "ready" },
  });
}

/**
 * Owner-approved site publication. Social adapters stay separate and disabled.
 * Only published episodes (and published parts) are readable on the storefront.
 */
export async function publishEpisodeToSite(input: {
  episodeId: string;
  staffId: string;
  publishParts?: boolean;
}) {
  await requireAnimationStudioEnabled();
  const episode = await requireEpisode(input.episodeId);
  if (episode.publishStatus === "archived") throw new AnimationStudioError("episode_archived");
  if (!episode.masterVideoAssetId) throw new AnimationStudioError("master_video_required");

  const assetIds = [
    episode.masterVideoAssetId,
    episode.posterAssetId,
    episode.thumbnailAssetId,
    episode.subtitleAssetId,
    ...episode.parts.map((part) => part.videoAssetId),
    ...episode.parts.map((part) => part.thumbnailAssetId),
  ].filter(Boolean);

  return prisma.$transaction(async (tx) => {
    if (assetIds.length) {
      await tx.animAsset.updateMany({
        where: { id: { in: assetIds } },
        data: { visibility: "published", approved: true },
      });
    }
    if (input.publishParts !== false) {
      await tx.animEpisodePart.updateMany({
        where: { episodeId: episode.id, videoAssetId: { not: "" } },
        data: { publishStatus: "published" },
      });
    }
    await tx.animSeries.update({
      where: { id: episode.season.seriesId },
      data: { publishStatus: "published" },
    });
    const updated = await tx.animEpisode.update({
      where: { id: episode.id },
      data: {
        publishStatus: "published",
        publishedAt: new Date(),
        publishedByStaffId: input.staffId,
      },
    });
    await tx.animApproval.create({
      data: {
        kind: "publish",
        targetType: "episode",
        targetId: episode.id,
        status: "approved",
        requestedByStaffId: input.staffId,
        decidedByStaffId: input.staffId,
        decidedAt: new Date(),
        note: "site:published",
      },
    });
    return updated;
  });
}

export async function unpublishEpisode(input: { episodeId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const episode = await requireEpisode(input.episodeId);
  return prisma.$transaction(async (tx) => {
    await tx.animEpisodePart.updateMany({
      where: { episodeId: episode.id },
      data: { publishStatus: "archived" },
    });
    const updated = await tx.animEpisode.update({
      where: { id: episode.id },
      data: {
        publishStatus: "archived",
        publishedAt: null,
        publishedByStaffId: input.staffId,
      },
    });
    await tx.animApproval.create({
      data: {
        kind: "publish",
        targetType: "episode",
        targetId: episode.id,
        status: "rejected",
        requestedByStaffId: input.staffId,
        decidedByStaffId: input.staffId,
        decidedAt: new Date(),
        note: "site:archived",
      },
    });
    return updated;
  });
}

export async function setSeriesPublishStatus(input: {
  seriesId: string;
  publishStatus: string;
}) {
  await requireAnimationStudioEnabled();
  assertPublishStatus(input.publishStatus);
  return prisma.animSeries.update({
    where: { id: input.seriesId },
    data: { publishStatus: input.publishStatus },
  });
}

/** Published series/episodes for sitemap + video SEO (no private drafts). */
export async function listPublishedSeriesCatalog() {
  return prisma.animSeries.findMany({
    where: { publishStatus: "published" },
    orderBy: { updatedAt: "desc" },
    select: {
      slug: true,
      updatedAt: true,
      coverAssetId: true,
      seasons: {
        orderBy: { number: "asc" },
        select: {
          number: true,
          episodes: {
            where: { publishStatus: "published" },
            orderBy: { number: "asc" },
            select: {
              number: true,
              updatedAt: true,
              publishedAt: true,
              masterVideoAssetId: true,
              thumbnailAssetId: true,
              posterAssetId: true,
              durationTargetSec: true,
              titleEn: true,
              titleVi: true,
              synopsisEn: true,
              synopsisVi: true,
            },
          },
        },
      },
    },
  });
}

/** Storefront: published series by slug, or null. */
export async function getPublishedSeriesBySlug(slug: string) {
  return prisma.animSeries.findFirst({
    where: { slug, publishStatus: "published" },
    include: {
      characters: { orderBy: { key: "asc" } },
      seasons: {
        orderBy: { number: "asc" },
        include: {
          episodes: {
            where: { publishStatus: "published" },
            orderBy: { number: "asc" },
            include: {
              parts: {
                where: { publishStatus: "published" },
                orderBy: { number: "asc" },
              },
            },
          },
        },
      },
    },
  });
}

export async function getPublishedEpisode(seriesSlug: string, seasonNumber: number, episodeNumber: number) {
  const series = await getPublishedSeriesBySlug(seriesSlug);
  if (!series) return null;
  const season = series.seasons.find((row) => row.number === seasonNumber);
  const episode = season?.episodes.find((row) => row.number === episodeNumber);
  if (!season || !episode) return null;
  return { series, season, episode };
}

/** Public media: only assets marked visibility=published and linked to a published episode/series. */
export async function getPublishedPublicAsset(assetId: string) {
  const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
  if (!asset || asset.visibility !== "published") return null;

  if (asset.episodeId) {
    const episode = await prisma.animEpisode.findUnique({ where: { id: asset.episodeId } });
    if (!episode || episode.publishStatus !== "published") return null;
    const linked =
      episode.masterVideoAssetId === asset.id
      || episode.posterAssetId === asset.id
      || episode.thumbnailAssetId === asset.id
      || episode.subtitleAssetId === asset.id;
    if (linked) return asset;
    const part = await prisma.animEpisodePart.findFirst({
      where: {
        episodeId: episode.id,
        publishStatus: "published",
        OR: [{ videoAssetId: asset.id }, { thumbnailAssetId: asset.id }],
      },
    });
    return part ? asset : null;
  }

  if (asset.seriesId) {
    const series = await prisma.animSeries.findUnique({ where: { id: asset.seriesId } });
    if (series?.publishStatus === "published" && series.coverAssetId === asset.id) return asset;
  }
  return null;
}
