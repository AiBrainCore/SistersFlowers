import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { storeUploadedAsset } from "./catalog";
import { requireAnimationStudioEnabled } from "./settings";

export const PRODUCTION_MANIFEST_VERSION = "sf-production-package-v1";

export type ProductionPackageFile = {
  role: "master" | "part" | "poster" | "thumbnail" | "subtitle" | "script" | "source";
  path: string;
  mimeType: string;
  sha256: string;
  byteSize: number;
  partNumber?: number;
  titleEn?: string;
  titleVi?: string;
  titleRu?: string;
  titleKo?: string;
  titleZh?: string;
  durationSec?: number;
};

export type ProductionPackageManifest = {
  version: typeof PRODUCTION_MANIFEST_VERSION;
  seriesSlug: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeSlug: string;
  durationSec: number;
  primaryLocale?: string;
  titles: { en: string; vi: string; ru: string; ko: string; zh: string };
  synopses?: { en?: string; vi?: string; ru?: string; ko?: string; zh?: string };
  files: ProductionPackageFile[];
  provider?: {
    requestIds?: string[];
    modelIds?: string[];
    actualCostMicros?: number;
  };
  metadata?: Record<string, unknown>;
};

export type ProductionPackageBinary = {
  path: string;
  bytes: Buffer;
};

const ROLE_MIME: Record<ProductionPackageFile["role"], Set<string>> = {
  master: new Set(["video/mp4"]),
  part: new Set(["video/mp4"]),
  poster: new Set(["image/jpeg", "image/png", "image/webp"]),
  thumbnail: new Set(["image/jpeg", "image/png", "image/webp"]),
  subtitle: new Set(["application/x-subrip", "text/vtt", "text/plain"]),
  script: new Set(["text/plain"]),
  source: new Set(["image/png", "image/jpeg", "image/webp", "video/mp4", "text/plain"]),
};

function canonicalManifestJson(manifest: ProductionPackageManifest) {
  return JSON.stringify(manifest);
}

export function packageKeyForManifest(manifest: ProductionPackageManifest) {
  return createHash("sha256").update(canonicalManifestJson(manifest)).digest("hex");
}

export function parseProductionManifest(raw: unknown): ProductionPackageManifest {
  if (!raw || typeof raw !== "object") throw new AnimationStudioError("invalid_manifest");
  const row = raw as Record<string, unknown>;
  if (row.version !== PRODUCTION_MANIFEST_VERSION) throw new AnimationStudioError("unsupported_manifest_version");
  if (typeof row.seriesSlug !== "string" || !row.seriesSlug.trim()) throw new AnimationStudioError("invalid_manifest");
  if (!Number.isInteger(row.seasonNumber) || Number(row.seasonNumber) < 1) throw new AnimationStudioError("invalid_manifest");
  if (!Number.isInteger(row.episodeNumber) || Number(row.episodeNumber) < 1) throw new AnimationStudioError("invalid_manifest");
  if (typeof row.episodeSlug !== "string" || !row.episodeSlug.trim()) throw new AnimationStudioError("invalid_manifest");
  if (!Number.isInteger(row.durationSec) || Number(row.durationSec) < 5 || Number(row.durationSec) > 600) {
    throw new AnimationStudioError("invalid_duration");
  }
  const titles = row.titles as ProductionPackageManifest["titles"] | undefined;
  if (!titles?.en || !titles.vi || !titles.ru || !titles.ko || !titles.zh) {
    throw new AnimationStudioError("invalid_manifest");
  }
  if (!Array.isArray(row.files) || row.files.length < 1) throw new AnimationStudioError("invalid_manifest");
  const files = row.files as ProductionPackageFile[];
  const masters = files.filter((file) => file.role === "master");
  if (masters.length !== 1) throw new AnimationStudioError("master_video_required");
  for (const file of files) {
    if (!ROLE_MIME[file.role]?.has(file.mimeType)) throw new AnimationStudioError("unsupported_media");
    if (!/^[a-f0-9]{64}$/i.test(file.sha256)) throw new AnimationStudioError("checksum_mismatch");
    if (!Number.isInteger(file.byteSize) || file.byteSize < 1 || file.byteSize > 80 * 1024 * 1024) {
      throw new AnimationStudioError("invalid_asset_size");
    }
    if (file.role === "part") {
      if (!Number.isInteger(file.partNumber) || Number(file.partNumber) < 1) {
        throw new AnimationStudioError("invalid_manifest");
      }
      if (!Number.isInteger(file.durationSec) || Number(file.durationSec) < 5 || Number(file.durationSec) > 600) {
        throw new AnimationStudioError("invalid_duration");
      }
    }
  }
  return row as ProductionPackageManifest;
}

function findBinary(files: ProductionPackageBinary[], pathName: string) {
  const match = files.find((file) => file.path === pathName);
  if (!match) throw new AnimationStudioError("missing_package_file");
  return match;
}

function assertChecksum(bytes: Buffer, expected: string, byteSize: number) {
  if (bytes.byteLength !== byteSize) throw new AnimationStudioError("checksum_mismatch");
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== expected.toLowerCase()) throw new AnimationStudioError("checksum_mismatch");
}

/**
 * Import a finished production package. Never calls paid AI providers.
 * Idempotent on seriesId + packageKey (manifest hash).
 */
export async function importProductionPackage(input: {
  seriesId: string;
  manifest: unknown;
  files: ProductionPackageBinary[];
  staffId: string;
  dryRun?: boolean;
}) {
  await requireAnimationStudioEnabled();
  const manifest = parseProductionManifest(input.manifest);
  const packageKey = packageKeyForManifest(manifest);

  const existing = await prisma.animProductionPackageImport.findUnique({
    where: { seriesId_packageKey: { seriesId: input.seriesId, packageKey } },
  });
  if (existing?.status === "applied") {
    return { status: "applied" as const, importId: existing.id, episodeId: existing.episodeId, reused: true };
  }

  const series = await prisma.animSeries.findUnique({ where: { id: input.seriesId } });
  if (!series || series.slug !== manifest.seriesSlug) throw new AnimationStudioError("series_mismatch");

  const season = await prisma.animSeason.findFirst({
    where: { seriesId: series.id, number: manifest.seasonNumber },
  });
  if (!season) throw new AnimationStudioError("season_missing");

  for (const file of manifest.files) {
    const binary = findBinary(input.files, file.path);
    assertChecksum(binary.bytes, file.sha256, file.byteSize);
  }

  const report = {
    packageKey,
    fileCount: manifest.files.length,
    provider: manifest.provider || null,
    dryRun: Boolean(input.dryRun),
  };

  if (input.dryRun) {
    const row = await prisma.animProductionPackageImport.create({
      data: {
        seriesId: series.id,
        packageKey: `${packageKey}:dry:${Date.now()}`,
        manifestVersion: manifest.version,
        manifestJson: JSON.stringify(manifest),
        reportJson: JSON.stringify(report),
        status: "dry_run",
        createdByStaffId: input.staffId,
      },
    });
    return { status: "dry_run" as const, importId: row.id, episodeId: null, reused: false };
  }

  let episode = await prisma.animEpisode.findFirst({
    where: { seasonId: season.id, number: manifest.episodeNumber },
  });
  if (!episode) {
    episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: manifest.episodeNumber,
        slug: manifest.episodeSlug,
        titleEn: manifest.titles.en,
        titleVi: manifest.titles.vi,
        titleRu: manifest.titles.ru,
        titleKo: manifest.titles.ko,
        titleZh: manifest.titles.zh,
        synopsisEn: manifest.synopses?.en || "",
        synopsisVi: manifest.synopses?.vi || "",
        synopsisRu: manifest.synopses?.ru || "",
        synopsisKo: manifest.synopses?.ko || "",
        synopsisZh: manifest.synopses?.zh || "",
        durationTargetSec: manifest.durationSec,
        primaryLocale: manifest.primaryLocale || "vi",
        publishStatus: "draft",
        status: "draft",
      },
    });
  } else {
    episode = await prisma.animEpisode.update({
      where: { id: episode.id },
      data: {
        titleEn: manifest.titles.en,
        titleVi: manifest.titles.vi,
        titleRu: manifest.titles.ru,
        titleKo: manifest.titles.ko,
        titleZh: manifest.titles.zh,
        synopsisEn: manifest.synopses?.en || episode.synopsisEn,
        synopsisVi: manifest.synopses?.vi || episode.synopsisVi,
        synopsisRu: manifest.synopses?.ru || episode.synopsisRu,
        synopsisKo: manifest.synopses?.ko || episode.synopsisKo,
        synopsisZh: manifest.synopses?.zh || episode.synopsisZh,
        durationTargetSec: manifest.durationSec,
        primaryLocale: manifest.primaryLocale || episode.primaryLocale,
      },
    });
  }

  const assetIds: Record<string, string> = {};
  for (const file of manifest.files) {
    const binary = findBinary(input.files, file.path);
    const kind =
      file.role === "master" || file.role === "part" ? "render"
        : file.role === "subtitle" ? "captions"
          : file.role === "script" ? "other"
            : "reference";
    const asset = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: episode.id,
      kind,
      mimeType: file.mimeType,
      bytes: binary.bytes,
      source: "import",
      storageKey: `private/${series.id}/import/${packageKey}/${file.path.replace(/[^a-zA-Z0-9._-]+/g, "_")}`,
    });
    assetIds[file.path] = asset.id;

    if (file.role === "script") {
      const latest = await prisma.animScriptVersion.findFirst({
        where: { episodeId: episode.id },
        orderBy: { version: "desc" },
      });
      const version = (latest?.version || 0) + 1;
      await prisma.animScriptVersion.create({
        data: {
          episodeId: episode.id,
          version,
          body: binary.bytes.toString("utf8").slice(0, 20000),
          notes: "production package import",
          createdByStaffId: input.staffId,
          status: "draft",
        },
      });
      await prisma.animEpisode.update({
        where: { id: episode.id },
        data: { currentScriptVersion: version },
      });
    }

    if (file.role === "part" && file.partNumber) {
      const slug = `part-${String(file.partNumber).padStart(2, "0")}`;
      await prisma.animEpisodePart.upsert({
        where: { episodeId_number: { episodeId: episode.id, number: file.partNumber } },
        create: {
          episodeId: episode.id,
          number: file.partNumber,
          slug,
          titleEn: file.titleEn || `Part ${file.partNumber}`,
          titleVi: file.titleVi || `Phần ${file.partNumber}`,
          titleRu: file.titleRu || `Часть ${file.partNumber}`,
          titleKo: file.titleKo || `${file.partNumber}부`,
          titleZh: file.titleZh || `第 ${file.partNumber} 段`,
          durationSec: file.durationSec || 40,
          videoAssetId: asset.id,
          publishStatus: "draft",
        },
        update: {
          videoAssetId: asset.id,
          durationSec: file.durationSec || 40,
          titleEn: file.titleEn || undefined,
          titleVi: file.titleVi || undefined,
          titleRu: file.titleRu || undefined,
          titleKo: file.titleKo || undefined,
          titleZh: file.titleZh || undefined,
        },
      });
    }
  }

  const master = manifest.files.find((file) => file.role === "master")!;
  const poster = manifest.files.find((file) => file.role === "poster");
  const thumb = manifest.files.find((file) => file.role === "thumbnail");
  const subtitle = manifest.files.find((file) => file.role === "subtitle");

  episode = await prisma.animEpisode.update({
    where: { id: episode.id },
    data: {
      masterVideoAssetId: assetIds[master.path] || "",
      posterAssetId: poster ? assetIds[poster.path] || "" : "",
      thumbnailAssetId: thumb ? assetIds[thumb.path] || "" : "",
      subtitleAssetId: subtitle ? assetIds[subtitle.path] || "" : "",
      publishStatus: "ready",
    },
  });

  try {
    const row = await prisma.animProductionPackageImport.create({
      data: {
        seriesId: series.id,
        episodeId: episode.id,
        packageKey,
        manifestVersion: manifest.version,
        manifestJson: JSON.stringify(manifest),
        reportJson: JSON.stringify({ ...report, assetIds }),
        status: "applied",
        createdByStaffId: input.staffId,
      },
    });
    return { status: "applied" as const, importId: row.id, episodeId: episode.id, reused: false };
  } catch (error) {
    const conflict =
      typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002";
    if (conflict) {
      const again = await prisma.animProductionPackageImport.findUnique({
        where: { seriesId_packageKey: { seriesId: series.id, packageKey } },
      });
      if (again) {
        return { status: "applied" as const, importId: again.id, episodeId: again.episodeId, reused: true };
      }
    }
    throw error;
  }
}
