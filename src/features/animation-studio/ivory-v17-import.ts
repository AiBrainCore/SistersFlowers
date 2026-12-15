import { createHash } from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { writeFile, unlink } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import { prisma } from "@/lib/db";
import { approveAsset } from "./catalog";
import { AnimationStudioError } from "./errors";
import {
  IVORY_V17_INVENTORY,
  IVORY_V17_SEASON_TITLES,
  IVORY_V17_STORAGE,
  IVORY_V17_TITLES,
} from "./ivory-v17-package";
import { requireAnimationStudioEnabled } from "./settings";
import { importFalCdnAsset } from "./url-import";
import { readPrivateObject } from "./storage";

const execFileAsync = promisify(execFile);

async function measureMediaDurationMs(bytes: Buffer, ext: string): Promise<number> {
  const path = join(tmpdir(), `sf-ivory-v17-${Date.now()}.${ext}`);
  try {
    await writeFile(path, bytes);
    const { stdout } = await execFileAsync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", path],
      { timeout: 60_000 },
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
    where: { slug: IVORY_V17_INVENTORY.seriesSlug },
    include: {
      seasons: {
        where: { number: IVORY_V17_INVENTORY.seasonNumber },
        include: { episodes: { where: { number: IVORY_V17_INVENTORY.episodeNumber } } },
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
        number: IVORY_V17_INVENTORY.seasonNumber,
        titleEn: IVORY_V17_SEASON_TITLES.en,
        titleVi: IVORY_V17_SEASON_TITLES.vi,
        titleRu: IVORY_V17_SEASON_TITLES.ru,
        titleKo: IVORY_V17_SEASON_TITLES.ko,
        titleZh: IVORY_V17_SEASON_TITLES.zh,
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
        number: IVORY_V17_INVENTORY.episodeNumber,
        slug: IVORY_V17_INVENTORY.episodeSlug,
        titleEn: IVORY_V17_TITLES.en,
        titleVi: IVORY_V17_TITLES.vi,
        titleRu: IVORY_V17_TITLES.ru,
        titleKo: IVORY_V17_TITLES.ko,
        titleZh: IVORY_V17_TITLES.zh,
        durationTargetSec: IVORY_V17_INVENTORY.durationTargetSec,
        primaryLocale: IVORY_V17_INVENTORY.primaryLocale,
        status: "draft",
        publishStatus: "draft",
      },
    });
  }

  return { series, season, episode, characters: series.characters };
}

/**
 * Import IVORY S01E01 V17 Final Master + 12 scenes + audio.
 * Never regenerates media. Never publishes. Never attaches subtitles.
 */
export async function importIvoryS01E01V17(input: { staffId: string; dryRun?: boolean }) {
  await requireAnimationStudioEnabled();
  if (IVORY_V17_INVENTORY.scenes.length !== 12) {
    throw new AnimationStudioError("invalid_manifest");
  }

  const { series, episode, characters } = await ensureIvoryEpisode();

  if (input.dryRun) {
    return {
      dryRun: true as const,
      seriesId: series.id,
      episodeId: episode.id,
      sceneCount: IVORY_V17_INVENTORY.scenes.length,
      blockers: [
        IVORY_V17_INVENTORY.publishing.social.status === "blocked_missing_inventory_fields"
          ? "social_fields_missing_from_inventory"
          : null,
      ].filter(Boolean),
    };
  }

  const existingVersion = await prisma.animEpisodeVersion.findUnique({
    where: {
      episodeId_versionNumber: {
        episodeId: episode.id,
        versionNumber: IVORY_V17_INVENTORY.versionNumber,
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
      sceneCount: 12,
    };
  }

  const master = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "render",
    url: IVORY_V17_INVENTORY.compose.masterUrl,
    storageKey: IVORY_V17_STORAGE.master,
  });

  const thumb = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "frame",
    url: IVORY_V17_INVENTORY.compose.thumbnailUrl,
    storageKey: IVORY_V17_STORAGE.thumbnail,
  });

  const originalMp3 = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "audio",
    url: IVORY_V17_INVENTORY.soundtrack.originalMp3.url,
    storageKey: IVORY_V17_STORAGE.originalMp3,
  });

  const normalizedWav = await importFalCdnAsset({
    seriesId: series.id,
    episodeId: episode.id,
    kind: "audio",
    url: IVORY_V17_INVENTORY.soundtrack.normalizedWav.url,
    storageKey: IVORY_V17_STORAGE.normalizedWav,
    largeAudio: true,
  });

  const sceneImports: Array<{
    sceneNumber: number;
    assetId: string;
    sha256: string;
    byteSize: number;
    storageKey: string;
    startMs: number;
    durationMs: number;
    clipId?: string;
  }> = [];

  for (const scene of IVORY_V17_INVENTORY.scenes) {
    const imported = await importFalCdnAsset({
      seriesId: series.id,
      episodeId: episode.id,
      kind: "render",
      url: scene.url,
      storageKey: IVORY_V17_STORAGE.scene(scene.sceneNumber, scene.filename),
    });
    await approveAsset(imported.asset.id);
    sceneImports.push({
      sceneNumber: scene.sceneNumber,
      assetId: imported.asset.id,
      sha256: imported.sha256,
      byteSize: imported.byteSize,
      storageKey: imported.asset.storageKey,
      startMs: scene.startMs,
      durationMs: scene.durationMs,
    });
  }

  await Promise.all([
    approveAsset(master.asset.id),
    approveAsset(thumb.asset.id),
    approveAsset(originalMp3.asset.id),
    approveAsset(normalizedWav.asset.id),
  ]);

  const masterBytes = await readPrivateObject(master.asset.storageKey);
  const durationMs = await measureMediaDurationMs(masterBytes, "mp4");

  // Register scenes as private reusable library clips (not published episode parts).
  for (const scene of sceneImports) {
    const title = `S01E01 V17 Scene ${String(scene.sceneNumber).padStart(2, "0")}`;
    const existingClip = await prisma.animAnimationClip.findFirst({
      where: {
        seriesId: series.id,
        title,
        assetId: scene.assetId,
      },
    });
    if (existingClip) {
      scene.clipId = existingClip.id;
      continue;
    }
    const clip = await prisma.animAnimationClip.create({
      data: {
        seriesId: series.id,
        characterKey: "ivory",
        emotion: "production",
        action: `scene-${String(scene.sceneNumber).padStart(2, "0")}`,
        costume: "",
        durationMs: scene.durationMs,
        assetId: scene.assetId,
        title,
        status: "ready",
        createdByStaffId: input.staffId,
      },
    });
    scene.clipId = clip.id;
  }

  const assetReport = {
    versionLabel: IVORY_V17_INVENTORY.versionLabel,
    composeRequestId: IVORY_V17_INVENTORY.compose.requestId,
    master: {
      assetId: master.asset.id,
      sha256: master.sha256,
      byteSize: master.byteSize,
      mimeType: master.mimeType,
      storageKey: master.asset.storageKey,
      sourceUrl: IVORY_V17_INVENTORY.compose.masterUrl,
    },
    thumbnail: {
      assetId: thumb.asset.id,
      sha256: thumb.sha256,
      byteSize: thumb.byteSize,
      storageKey: thumb.asset.storageKey,
    },
    soundtrackOriginalMp3: {
      assetId: originalMp3.asset.id,
      sha256: originalMp3.sha256,
      byteSize: originalMp3.byteSize,
      storageKey: originalMp3.asset.storageKey,
      musicRequestId: IVORY_V17_INVENTORY.soundtrack.originalMp3.musicRequestId,
    },
    soundtrackNormalizedWav: {
      assetId: normalizedWav.asset.id,
      sha256: normalizedWav.sha256,
      byteSize: normalizedWav.byteSize,
      storageKey: normalizedWav.asset.storageKey,
      normalizeRequestId: IVORY_V17_INVENTORY.soundtrack.normalizedWav.normalizeRequestId,
      ingestionPath: "url_import_large_audio",
    },
    scenes: sceneImports,
    durationMs,
    characterKeys: characters.map((row) => row.key),
    subtitles: { attached: false },
    publishingDraft: IVORY_V17_INVENTORY.publishing,
  };

  const manifestJson = JSON.stringify(
    {
      schemaVersion: "sf-production-package-v1",
      submissionKey: "ivory-s01e01-v17-master",
      series: "ivory",
      season: 1,
      episode: 1,
      version: 17,
      approval: { status: "approved", note: "Owner-approved V17 Final Master" },
      publish: { website: "unpublished", social: "draft_only" },
      ...assetReport,
    },
    null,
    2,
  );

  const version = await prisma.$transaction(async (tx) => {
    await tx.animEpisodeVersion.updateMany({
      where: { episodeId: episode.id, isActiveMaster: true },
      data: { isActiveMaster: false, approvalStatus: "superseded" },
    });

    const row = existingVersion
      ? await tx.animEpisodeVersion.update({
        where: { id: existingVersion.id },
        data: {
          label: IVORY_V17_INVENTORY.versionLabel,
          changeNotes: "Owner-approved Final Master V17 — 12 scenes + score, no burned subtitles",
          videoAssetId: master.asset.id,
          thumbnailAssetId: thumb.asset.id,
          soundtrackAssetId: normalizedWav.asset.id,
          durationMs,
          approvalStatus: "approved",
          approvedAt: new Date(),
          approvedByStaffId: input.staffId,
          isActiveMaster: true,
          productionManifestJson: manifestJson,
          createdByStaffId: input.staffId,
        },
      })
      : await tx.animEpisodeVersion.create({
        data: {
          episodeId: episode.id,
          versionNumber: IVORY_V17_INVENTORY.versionNumber,
          label: IVORY_V17_INVENTORY.versionLabel,
          changeNotes: "Owner-approved Final Master V17 — 12 scenes + score, no burned subtitles",
          videoAssetId: master.asset.id,
          thumbnailAssetId: thumb.asset.id,
          soundtrackAssetId: normalizedWav.asset.id,
          durationMs,
          approvalStatus: "approved",
          approvedAt: new Date(),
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
        durationTargetSec: IVORY_V17_INVENTORY.durationTargetSec,
        primaryLocale: IVORY_V17_INVENTORY.primaryLocale,
        masterVideoAssetId: master.asset.id,
        thumbnailAssetId: thumb.asset.id,
        posterAssetId: thumb.asset.id,
        // Explicitly do not attach unverified subtitles to V17.
        subtitleAssetId: "",
        titleEn: IVORY_V17_TITLES.en,
        titleVi: IVORY_V17_TITLES.vi,
        titleRu: IVORY_V17_TITLES.ru,
        titleKo: IVORY_V17_TITLES.ko,
        titleZh: IVORY_V17_TITLES.zh,
      },
    });

    const packageKey = createHash("sha256").update(manifestJson).digest("hex");
    await tx.animProductionPackageImport.upsert({
      where: { seriesId_packageKey: { seriesId: series.id, packageKey } },
      create: {
        seriesId: series.id,
        episodeId: episode.id,
        packageKey,
        manifestVersion: "sf-production-package-v1",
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
    soundtrackAssetId: normalizedWav.asset.id,
    originalMp3AssetId: originalMp3.asset.id,
    sceneCount: sceneImports.length,
    sceneAssetIds: sceneImports.map((row) => row.assetId),
    durationMs,
    masterSha256: master.sha256,
    masterByteSize: master.byteSize,
    normalizedWavByteSize: normalizedWav.byteSize,
    publishStatus: "ready" as const,
    approvalStatus: "approved" as const,
    blockers: [
      IVORY_V17_INVENTORY.publishing.social.status === "blocked_missing_inventory_fields"
        ? "social_fields_missing_from_inventory"
        : null,
    ].filter(Boolean),
  };
}
