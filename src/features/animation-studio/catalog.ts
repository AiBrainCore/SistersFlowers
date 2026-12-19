import { createHash, randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { KEY_RE, SLUG_RE } from "./locale-text";
import { requireAnimationStudioEnabled } from "./settings";
import { deletePrivateObject, writePrivateObject } from "./storage";
import { validateAssetBytes } from "./media-validate";

export type LocaleFields = {
  en: string;
  vi: string;
  ru: string;
  ko: string;
  zh: string;
};

function titles(prefix: "title" | "synopsis" | "name", value: LocaleFields) {
  return {
    [`${prefix}En`]: value.en.trim(),
    [`${prefix}Vi`]: value.vi.trim(),
    [`${prefix}Ru`]: value.ru.trim(),
    [`${prefix}Ko`]: value.ko.trim(),
    [`${prefix}Zh`]: value.zh.trim(),
  };
}

function requireFive(value: LocaleFields, field: string) {
  for (const locale of ["en", "vi", "ru", "ko", "zh"] as const) {
    if (!value[locale]?.trim()) {
      throw new AnimationStudioError("missing_locale", `${field}.${locale}`);
    }
  }
}

export async function listSeries() {
  await requireAnimationStudioEnabled();
  return prisma.animSeries.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { seasons: true, characters: true, assets: true } },
    },
  });
}

export async function getSeries(id: string) {
  await requireAnimationStudioEnabled();
  return prisma.animSeries.findUnique({
    where: { id },
    include: {
      seasons: {
        orderBy: { number: "asc" },
        include: {
          episodes: {
            orderBy: { number: "asc" },
            include: {
              productions: { orderBy: { createdAt: "desc" }, take: 1 },
              scripts: { orderBy: { version: "desc" }, take: 1 },
              parts: { orderBy: { number: "asc" } },
            },
          },
        },
      },
      characters: { orderBy: { key: "asc" } },
      assets: { orderBy: { createdAt: "desc" }, take: 40 },
    },
  });
}

export async function createSeries(input: {
  slug: string;
  titles: LocaleFields;
  synopsis: LocaleFields;
  bibleNotes?: string;
}) {
  await requireAnimationStudioEnabled();
  const slug = input.slug.trim().toLowerCase();
  if (!SLUG_RE.test(slug)) throw new AnimationStudioError("invalid_slug");
  requireFive(input.titles, "title");
  requireFive(input.synopsis, "synopsis");
  return prisma.animSeries.create({
    data: {
      slug,
      ...titles("title", input.titles),
      ...titles("synopsis", input.synopsis),
      bibleNotes: (input.bibleNotes || "").slice(0, 8000),
    } as {
      slug: string;
      titleEn: string;
      titleVi: string;
      titleRu: string;
      titleKo: string;
      titleZh: string;
      synopsisEn: string;
      synopsisVi: string;
      synopsisRu: string;
      synopsisKo: string;
      synopsisZh: string;
      bibleNotes: string;
    },
  });
}

export async function createSeason(input: {
  seriesId: string;
  number: number;
  titles: LocaleFields;
  episodeTarget?: number;
}) {
  await requireAnimationStudioEnabled();
  if (!Number.isInteger(input.number) || input.number < 1 || input.number > 99) {
    throw new AnimationStudioError("invalid_season");
  }
  requireFive(input.titles, "title");
  return prisma.animSeason.create({
    data: {
      seriesId: input.seriesId,
      number: input.number,
      ...titles("title", input.titles),
      episodeTarget: Math.min(60, Math.max(1, input.episodeTarget || 20)),
    } as {
      seriesId: string;
      number: number;
      titleEn: string;
      titleVi: string;
      titleRu: string;
      titleKo: string;
      titleZh: string;
      episodeTarget: number;
    },
  });
}

export async function createEpisode(input: {
  seasonId: string;
  number: number;
  slug: string;
  titles: LocaleFields;
  durationTargetSec?: number;
}) {
  await requireAnimationStudioEnabled();
  const slug = input.slug.trim().toLowerCase();
  if (!SLUG_RE.test(slug)) throw new AnimationStudioError("invalid_slug");
  if (!Number.isInteger(input.number) || input.number < 1) {
    throw new AnimationStudioError("invalid_episode");
  }
  requireFive(input.titles, "title");
  const duration = input.durationTargetSec ?? 40;
  // CMS episodes may be long-form masters (e.g. 120s) with shorter parts.
  // AI timeline compose still enforces its own 30–45s bounds separately.
  if (!Number.isInteger(duration) || duration < 5 || duration > 600) {
    throw new AnimationStudioError("invalid_duration");
  }
  return prisma.animEpisode.create({
    data: {
      seasonId: input.seasonId,
      number: input.number,
      slug,
      ...titles("title", input.titles),
      durationTargetSec: duration,
    } as {
      seasonId: string;
      number: number;
      slug: string;
      titleEn: string;
      titleVi: string;
      titleRu: string;
      titleKo: string;
      titleZh: string;
      durationTargetSec: number;
    },
  });
}

export async function getEpisode(id: string) {
  await requireAnimationStudioEnabled();
  return prisma.animEpisode.findUnique({
    where: { id },
    include: {
      season: { include: { series: true } },
      scripts: { orderBy: { version: "desc" } },
      jobs: { orderBy: { createdAt: "desc" }, take: 20 },
      assets: { orderBy: { createdAt: "desc" }, take: 20 },
      versions: { orderBy: { versionNumber: "desc" } },
      parts: { orderBy: { number: "asc" } },
    },
  });
}

export async function createCharacter(input: {
  seriesId: string;
  key: string;
  names: LocaleFields;
  roleNote?: string;
  consistencyNotes?: string;
}) {
  await requireAnimationStudioEnabled();
  const key = input.key.trim().toLowerCase();
  if (!KEY_RE.test(key)) throw new AnimationStudioError("invalid_key");
  requireFive(input.names, "name");
  return prisma.animCharacter.create({
    data: {
      seriesId: input.seriesId,
      key,
      ...titles("name", input.names),
      roleNote: (input.roleNote || "").slice(0, 2000),
      consistencyNotes: (input.consistencyNotes || "").slice(0, 4000),
    } as {
      seriesId: string;
      key: string;
      nameEn: string;
      nameVi: string;
      nameRu: string;
      nameKo: string;
      nameZh: string;
      roleNote: string;
      consistencyNotes: string;
    },
  });
}

/** Each save creates a new immutable version. Previous drafts stay readable. */
export async function saveScriptVersion(input: {
  episodeId: string;
  body: string;
  notes?: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  const body = input.body.trim();
  if (body.length < 1 || body.length > 20000) {
    throw new AnimationStudioError("invalid_script");
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "AnimEpisode" WHERE "id" = ${input.episodeId} FOR UPDATE
        `;
        if (!locked[0]) throw new AnimationStudioError("not_found");
        const latest = await tx.animScriptVersion.findFirst({
          where: { episodeId: input.episodeId },
          orderBy: { version: "desc" },
        });
        const version = (latest?.version || 0) + 1;
        const created = await tx.animScriptVersion.create({
          data: {
            episodeId: input.episodeId,
            version,
            body,
            notes: (input.notes || "").slice(0, 2000),
            createdByStaffId: input.staffId,
            status: "draft",
          },
        });
        await tx.animEpisode.update({
          where: { id: input.episodeId },
          data: { currentScriptVersion: version },
        });
        return created;
      });
    } catch (error) {
      const conflict =
        typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002";
      if (!conflict || attempt === 4) throw error;
    }
  }
  throw new AnimationStudioError("script_version_conflict");
}

export async function approveScriptVersion(input: {
  scriptId: string;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  return prisma.$transaction(async (tx) => {
    const script = await tx.animScriptVersion.findUnique({ where: { id: input.scriptId } });
    if (!script) throw new AnimationStudioError("not_found");
    await tx.animScriptVersion.updateMany({
      where: { episodeId: script.episodeId, status: "approved", id: { not: script.id } },
      data: { status: "superseded" },
    });
    return tx.animScriptVersion.update({
      where: { id: script.id },
      data: {
        status: "approved",
        approvedByStaffId: input.staffId,
        approvedAt: new Date(),
      },
    });
  });
}

const ALLOWED_MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "audio/wav",
  "audio/mpeg",
  "video/mp4",
  "text/plain",
  "application/x-subrip",
  "text/vtt",
]);

export async function storeUploadedAsset(input: {
  seriesId?: string;
  characterId?: string;
  episodeId?: string;
  kind: string;
  mimeType: string;
  bytes: Buffer;
  source?: string;
  /** Stable key so a retry reuses the same render instead of creating an orphan. */
  storageKey?: string;
}) {
  await requireAnimationStudioEnabled();
  const declared = input.mimeType.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_MIME.has(declared)) throw new AnimationStudioError("unsupported_media");
  const maxBytes = input.source === "url_import_large_audio"
    ? 120 * 1024 * 1024
    : input.source === "compose"
      || input.source === "import"
      || input.source === "fal_reconcile"
      || input.source === "url_import"
      ? 80 * 1024 * 1024
      : 15 * 1024 * 1024;
  if (input.bytes.byteLength <= 0 || input.bytes.byteLength > maxBytes) {
    throw new AnimationStudioError("invalid_asset_size");
  }
  const mimeType = await validateAssetBytes(input.bytes, declared);
  const sha256 = createHash("sha256").update(input.bytes).digest("hex");
  const id = randomUUID();
  const storageKey = input.storageKey || `private/${input.seriesId || "unscoped"}/${id}`;
  if (input.storageKey) {
    const existing = await prisma.animAsset.findUnique({ where: { storageKey } });
    if (existing) return existing;
    await deletePrivateObject(storageKey).catch(() => null);
  }
  await writePrivateObject(storageKey, input.bytes);
  try {
    return await prisma.animAsset.create({
      data: {
        seriesId: input.seriesId || null,
        characterId: input.characterId || null,
        episodeId: input.episodeId || null,
        kind: input.kind.slice(0, 40) || "reference",
        storageKey,
        mimeType,
        byteSize: input.bytes.byteLength,
        sha256,
        visibility: "private",
        approved: false,
        source: input.source || "upload",
      },
    });
  } catch (error) {
    await deletePrivateObject(storageKey).catch(() => null);
    throw error;
  }
}

export async function approveAsset(assetId: string) {
  await requireAnimationStudioEnabled();
  return prisma.animAsset.update({
    where: { id: assetId },
    data: { approved: true },
  });
}

export async function getPrivateAsset(assetId: string) {
  return prisma.animAsset.findUnique({ where: { id: assetId } });
}
