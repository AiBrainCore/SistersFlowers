import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { approveAsset, storeUploadedAsset } from "./catalog";
import { AnimationStudioError } from "./errors";
import { requireAnimationStudioEnabled } from "./settings";

/**
 * Simple CMS path: staff uploads a finished master MP4 (+ optional thumbnail).
 * No AI generation. Episode stays private until Publishing → Publish.
 */
export async function uploadEpisodeMaster(input: {
  seriesId: string;
  seasonNumber: number;
  episodeNumber: number;
  titleEn: string;
  titleVi?: string;
  titleRu?: string;
  titleKo?: string;
  titleZh?: string;
  masterBytes: Buffer;
  masterMimeType: string;
  thumbnailBytes?: Buffer;
  thumbnailMimeType?: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  if (!Number.isInteger(input.seasonNumber) || input.seasonNumber < 1) {
    throw new AnimationStudioError("invalid_manifest");
  }
  if (!Number.isInteger(input.episodeNumber) || input.episodeNumber < 1) {
    throw new AnimationStudioError("invalid_manifest");
  }
  if (!input.titleEn.trim()) throw new AnimationStudioError("invalid_manifest");

  const series = await prisma.animSeries.findUnique({ where: { id: input.seriesId } });
  if (!series) throw new AnimationStudioError("not_found");

  let season = await prisma.animSeason.findUnique({
    where: { seriesId_number: { seriesId: series.id, number: input.seasonNumber } },
  });
  if (!season) {
    season = await prisma.animSeason.create({
      data: {
        seriesId: series.id,
        number: input.seasonNumber,
        titleEn: `Season ${String(input.seasonNumber).padStart(2, "0")}`,
        titleVi: `Mùa ${String(input.seasonNumber).padStart(2, "0")}`,
        titleRu: `Сезон ${String(input.seasonNumber).padStart(2, "0")}`,
        titleKo: `시즌 ${String(input.seasonNumber).padStart(2, "0")}`,
        titleZh: `第 ${input.seasonNumber} 季`,
        status: "in_production",
      },
    });
  }

  const titleEn = input.titleEn.trim().slice(0, 160);
  const titleVi = (input.titleVi || titleEn).trim().slice(0, 160);
  const titleRu = (input.titleRu || titleEn).trim().slice(0, 160);
  const titleKo = (input.titleKo || titleEn).trim().slice(0, 160);
  const titleZh = (input.titleZh || titleEn).trim().slice(0, 160);
  const slug = `episode-${String(input.episodeNumber).padStart(2, "0")}`;

  let episode = await prisma.animEpisode.findUnique({
    where: { seasonId_number: { seasonId: season.id, number: input.episodeNumber } },
  });
  if (!episode) {
    episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: input.episodeNumber,
        slug,
        titleEn,
        titleVi,
        titleRu,
        titleKo,
        titleZh,
        durationTargetSec: 120,
        primaryLocale: "vi",
        status: "draft",
        publishStatus: "draft",
      },
    });
  }

  const storageKey = `private/animation/series/${series.slug}/seasons/season-${String(input.seasonNumber).padStart(2, "0")}/episodes/s${String(input.seasonNumber).padStart(2, "0")}e${String(input.episodeNumber).padStart(2, "0")}/masters/upload-${createHash("sha256").update(input.masterBytes).digest("hex").slice(0, 16)}.mp4`;

  const master = await storeUploadedAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "render",
    mimeType: input.masterMimeType.split(";")[0].trim() || "video/mp4",
    bytes: input.masterBytes,
    source: "import",
    storageKey,
  });
  await approveAsset(master.id);

  let thumbnailId = "";
  if (input.thumbnailBytes?.byteLength) {
    const thumbKey = `private/animation/series/${series.slug}/seasons/season-${String(input.seasonNumber).padStart(2, "0")}/episodes/s${String(input.seasonNumber).padStart(2, "0")}e${String(input.episodeNumber).padStart(2, "0")}/posters/upload-thumb.jpg`;
    const thumb = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: episode.id,
      kind: "frame",
      mimeType: input.thumbnailMimeType?.split(";")[0].trim() || "image/jpeg",
      bytes: input.thumbnailBytes,
      source: "import",
      storageKey: thumbKey,
    });
    await approveAsset(thumb.id);
    thumbnailId = thumb.id;
  }

  const latestVersion = await prisma.animEpisodeVersion.findFirst({
    where: { episodeId: episode.id },
    orderBy: { versionNumber: "desc" },
  });
  const nextVersion = (latestVersion?.versionNumber || 0) + 1;

  await prisma.$transaction(async (tx) => {
    await tx.animEpisodeVersion.updateMany({
      where: { episodeId: episode.id, isActiveMaster: true },
      data: { isActiveMaster: false, approvalStatus: "superseded" },
    });
    await tx.animEpisodeVersion.create({
      data: {
        episodeId: episode.id,
        versionNumber: nextVersion,
        label: `Upload v${nextVersion}`,
        changeNotes: "Uploaded finished master (CMS)",
        videoAssetId: master.id,
        thumbnailAssetId: thumbnailId,
        approvalStatus: "approved",
        approvedAt: new Date(),
        approvedByStaffId: input.staffId,
        isActiveMaster: true,
        createdByStaffId: input.staffId,
        productionManifestJson: JSON.stringify({
          source: "simple_master_upload",
          masterAssetId: master.id,
          thumbnailAssetId: thumbnailId || null,
        }),
      },
    });
    await tx.animEpisode.update({
      where: { id: episode.id },
      data: {
        titleEn,
        titleVi,
        titleRu,
        titleKo,
        titleZh,
        status: "approved",
        publishStatus: "ready",
        masterVideoAssetId: master.id,
        posterAssetId: thumbnailId || undefined,
        thumbnailAssetId: thumbnailId || undefined,
        subtitleAssetId: "",
      },
    });
  });

  return { episodeId: episode.id, masterAssetId: master.id, versionNumber: nextVersion };
}
