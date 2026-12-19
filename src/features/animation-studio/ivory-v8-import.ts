import { createHash } from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { writeFile, unlink } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { prisma } from "@/lib/db";
import { approveAsset } from "./catalog";
import { AnimationStudioError } from "./errors";
import { IVORY_V8_PACKAGE } from "./ivory-v8-package";
import { requireAnimationStudioEnabled } from "./settings";
import { importFalCdnAsset } from "./url-import";

const execFileAsync = promisify(execFile);

async function measureMp4DurationMs(bytes: Buffer): Promise<number> {
  const path = join(tmpdir(), `sf-ivory-v8-${Date.now()}.mp4`);
  try {
    await writeFile(path, bytes);
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
      { timeout: 30_000 },
    );
    const seconds = Number.parseFloat(stdout.trim());
    if (!Number.isFinite(seconds) || seconds <= 0) return 0;
    return Math.round(seconds * 1000);
  } catch {
    return 0;
  } finally {
    await unlink(path).catch(() => null);
  }
}

async function ensureIvoryEpisode() {
  const series = await prisma.animSeries.findUnique({
    where: { slug: IVORY_V8_PACKAGE.seriesSlug },
    include: {
      seasons: {
        where: { number: IVORY_V8_PACKAGE.seasonNumber },
        include: { episodes: { where: { number: IVORY_V8_PACKAGE.episodeNumber } } },
      },
      characters: { select: { id: true, key: true } },
    },
  });
  if (!series) throw new AnimationStudioError("ivory_series_missing");

  let season = series.seasons[0];
  if (!season) {
    season = await prisma.animSeason.create({
      data: {
        seriesId: series.id,
        number: IVORY_V8_PACKAGE.seasonNumber,
        titleEn: IVORY_V8_PACKAGE.seasonTitle.en,
        titleVi: IVORY_V8_PACKAGE.seasonTitle.vi,
        titleRu: IVORY_V8_PACKAGE.seasonTitle.ru,
        titleKo: IVORY_V8_PACKAGE.seasonTitle.ko,
        titleZh: IVORY_V8_PACKAGE.seasonTitle.zh,
        episodeTarget: 20,
        status: "in_production",
      },
      include: { episodes: true },
    });
  }

  let episode = season.episodes[0];
  if (!episode) {
    episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: IVORY_V8_PACKAGE.episodeNumber,
        slug: "the-black-envelope",
        titleEn: IVORY_V8_PACKAGE.title.en,
        titleVi: IVORY_V8_PACKAGE.title.vi,
        titleRu: IVORY_V8_PACKAGE.title.ru,
        titleKo: IVORY_V8_PACKAGE.title.ko,
        titleZh: IVORY_V8_PACKAGE.title.zh,
        durationTargetSec: IVORY_V8_PACKAGE.durationTargetSec,
        primaryLocale: IVORY_V8_PACKAGE.primaryLocale,
        status: "draft",
        publishStatus: "draft",
      },
    });
  }

  return { series, season, episode, characters: series.characters };
}

function buildManifest(report: Record<string, unknown>) {
  return JSON.stringify(
    {
      schemaVersion: IVORY_V8_PACKAGE.schemaVersion,
      submissionKey: IVORY_V8_PACKAGE.submissionKey,
      series: IVORY_V8_PACKAGE.seriesSlug,
      season: IVORY_V8_PACKAGE.seasonNumber,
      episode: IVORY_V8_PACKAGE.episodeNumber,
      version: IVORY_V8_PACKAGE.versionNumber,
      approval: {
        status: "approved",
        date: IVORY_V8_PACKAGE.approvalDate,
        note: "Owner approved Final Master V8",
      },
      publish: { website: "unpublished", social: "not_requested" },
      productionBible: IVORY_V8_PACKAGE.productionBible,
      knownDeviations: IVORY_V8_PACKAGE.knownDeviations,
      correctedScene: {
        label: IVORY_V8_PACKAGE.correctedScene.label,
        requestId: IVORY_V8_PACKAGE.correctedScene.requestId,
        model: IVORY_V8_PACKAGE.correctedScene.model,
        approvedPromptVi: IVORY_V8_PACKAGE.correctedScene.approvedPromptVi,
      },
      assets: report,
    },
    null,
    2,
  );
}

/**
 * Import IVORY S01E01 V8 into permanent private storage.
 * Idempotent via stable storage keys. Never triggers paid fal generation.
 * Leaves publishStatus at ready (Approved for site) but does NOT publish.
 */
export async function importIvoryS01E01V8(input: { staffId: string; dryRun?: boolean }) {
  await requireAnimationStudioEnabled();
  const { series, episode, characters } = await ensureIvoryEpisode();

  if (input.dryRun) {
    return {
      dryRun: true as const,
      seriesId: series.id,
      episodeId: episode.id,
      package: IVORY_V8_PACKAGE.submissionKey,
    };
  }

  const existingVersion = await prisma.animEpisodeVersion.findUnique({
    where: {
      episodeId_versionNumber: {
        episodeId: episode.id,
        versionNumber: IVORY_V8_PACKAGE.versionNumber,
      },
    },
  });
  if (existingVersion?.approvalStatus === "approved" && existingVersion.videoAssetId) {
    return {
      dryRun: false as const,
      idempotent: true,
      seriesId: series.id,
      episodeId: episode.id,
      versionId: existingVersion.id,
      masterAssetId: existingVersion.videoAssetId,
      thumbnailAssetId: existingVersion.thumbnailAssetId,
      soundtrackAssetId: existingVersion.soundtrackAssetId,
      durationMs: existingVersion.durationMs,
      publishStatus: episode.publishStatus,
      approvalStatus: existingVersion.approvalStatus,
    };
  }

  const master = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "render",
    url: IVORY_V8_PACKAGE.master.url,
    storageKey: IVORY_V8_PACKAGE.master.storageKey,
    expectedSha256: IVORY_V8_PACKAGE.master.expectedSha256,
  });

  const thumb = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "frame",
    url: IVORY_V8_PACKAGE.thumbnail.url,
    storageKey: IVORY_V8_PACKAGE.thumbnail.storageKey,
  });

  const soundtrack = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "audio",
    url: IVORY_V8_PACKAGE.soundtrack.url,
    storageKey: IVORY_V8_PACKAGE.soundtrack.storageKey,
  });

  const sceneVideo = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "render",
    url: IVORY_V8_PACKAGE.correctedScene.videoUrl,
    storageKey: IVORY_V8_PACKAGE.correctedScene.videoStorageKey,
  });

  const sceneRef = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "reference",
    url: IVORY_V8_PACKAGE.correctedScene.referenceUrl,
    storageKey: IVORY_V8_PACKAGE.correctedScene.referenceStorageKey,
  });

  // Re-read master bytes only when duration unknown — use stored asset size from import.
  const { readPrivateObject } = await import("./storage");
  const masterBytes = await readPrivateObject(master.asset.storageKey);
  const durationMs = await measureMp4DurationMs(masterBytes);

  await Promise.all([
    approveAsset(master.asset.id),
    approveAsset(thumb.asset.id),
    approveAsset(soundtrack.asset.id),
    approveAsset(sceneVideo.asset.id),
    approveAsset(sceneRef.asset.id),
  ]);

  const assetReport = {
    master: {
      assetId: master.asset.id,
      sha256: master.sha256,
      byteSize: master.byteSize,
      mimeType: master.mimeType,
      sourceUrl: IVORY_V8_PACKAGE.master.url,
      composeRequestId: IVORY_V8_PACKAGE.master.composeRequestId,
    },
    thumbnail: {
      assetId: thumb.asset.id,
      sha256: thumb.sha256,
      byteSize: thumb.byteSize,
    },
    soundtrack: {
      assetId: soundtrack.asset.id,
      sha256: soundtrack.sha256,
      byteSize: soundtrack.byteSize,
      normalizeRequestId: IVORY_V8_PACKAGE.soundtrack.normalizeRequestId,
    },
    correctedScene: {
      videoAssetId: sceneVideo.asset.id,
      referenceAssetId: sceneRef.asset.id,
      sha256: sceneVideo.sha256,
      byteSize: sceneVideo.byteSize,
      requestId: IVORY_V8_PACKAGE.correctedScene.requestId,
    },
    durationMs,
    characterKeys: characters.map((row) => row.key),
  };

  const manifestJson = buildManifest(assetReport);

  const version = await prisma.$transaction(async (tx) => {
    await tx.animEpisodeVersion.updateMany({
      where: { episodeId: episode.id, isActiveMaster: true },
      data: { isActiveMaster: false, approvalStatus: "superseded" },
    });

    const row = existingVersion
      ? await tx.animEpisodeVersion.update({
        where: { id: existingVersion.id },
        data: {
          label: IVORY_V8_PACKAGE.versionLabel,
          changeNotes: "Owner-approved Final Master V8 (2026-12-15)",
          videoAssetId: master.asset.id,
          thumbnailAssetId: thumb.asset.id,
          soundtrackAssetId: soundtrack.asset.id,
          durationMs,
          approvalStatus: "approved",
          approvedAt: new Date(`${IVORY_V8_PACKAGE.approvalDate}T12:00:00+07:00`),
          approvedByStaffId: input.staffId,
          isActiveMaster: true,
          productionManifestJson: manifestJson,
          createdByStaffId: input.staffId,
        },
      })
      : await tx.animEpisodeVersion.create({
        data: {
          episodeId: episode.id,
          versionNumber: IVORY_V8_PACKAGE.versionNumber,
          label: IVORY_V8_PACKAGE.versionLabel,
          changeNotes: "Owner-approved Final Master V8 (2026-12-15)",
          videoAssetId: master.asset.id,
          thumbnailAssetId: thumb.asset.id,
          soundtrackAssetId: soundtrack.asset.id,
          durationMs,
          approvalStatus: "approved",
          approvedAt: new Date(`${IVORY_V8_PACKAGE.approvalDate}T12:00:00+07:00`),
          approvedByStaffId: input.staffId,
          isActiveMaster: true,
          productionManifestJson: manifestJson,
          createdByStaffId: input.staffId,
        },
      });

    await tx.animEpisode.update({
      where: { id: episode.id },
      data: {
        status: "approved",
        publishStatus: "ready",
        durationTargetSec: IVORY_V8_PACKAGE.durationTargetSec,
        primaryLocale: IVORY_V8_PACKAGE.primaryLocale,
        masterVideoAssetId: master.asset.id,
        thumbnailAssetId: thumb.asset.id,
        posterAssetId: thumb.asset.id,
      },
    });

    const bibleBlock = [
      "",
      "## IVORY Production Bible (V8 approved 2026-12-15)",
      JSON.stringify(IVORY_V8_PACKAGE.productionBible, null, 2),
      "",
      "### Known issues",
      ...IVORY_V8_PACKAGE.knownDeviations.map((line) => `- ${line}`),
      "",
      "### Approved scene prompt (Mochi Ninja & Cookie)",
      IVORY_V8_PACKAGE.correctedScene.approvedPromptVi,
    ].join("\n");

    const currentBible = await tx.animSeries.findUnique({
      where: { id: series.id },
      select: { bibleNotes: true },
    });
    if (!currentBible?.bibleNotes.includes("IVORY Production Bible (V8")) {
      await tx.animSeries.update({
        where: { id: series.id },
        data: { bibleNotes: `${currentBible?.bibleNotes || ""}${bibleBlock}`.slice(0, 100_000) },
      });
    }

    await tx.animProductionPackageImport.upsert({
      where: {
        seriesId_packageKey: {
          seriesId: series.id,
          packageKey: createPackageKey(manifestJson),
        },
      },
      create: {
        seriesId: series.id,
        episodeId: episode.id,
        packageKey: createPackageKey(manifestJson),
        manifestVersion: IVORY_V8_PACKAGE.schemaVersion,
        manifestJson,
        reportJson: JSON.stringify(assetReport),
        status: "applied",
        createdByStaffId: input.staffId,
      },
      update: {
        episodeId: episode.id,
        reportJson: JSON.stringify(assetReport),
        status: "applied",
      },
    });

    return row;
  });

  return {
    dryRun: false as const,
    idempotent: false,
    seriesId: series.id,
    episodeId: episode.id,
    versionId: version.id,
    masterAssetId: master.asset.id,
    thumbnailAssetId: thumb.asset.id,
    soundtrackAssetId: soundtrack.asset.id,
    sceneVideoAssetId: sceneVideo.asset.id,
    durationMs,
    masterSha256: master.sha256,
    masterByteSize: master.byteSize,
    publishStatus: "ready" as const,
    approvalStatus: "approved" as const,
  };
}

function createPackageKey(manifestJson: string) {
  return createHash("sha256").update(manifestJson).digest("hex");
}
