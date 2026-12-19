import { createHash } from "crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { storeUploadedAsset } from "./catalog";
import { AnimationStudioError } from "./errors";
import { CAST_KEYS } from "./private-image-import";
import { requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";
import { readPrivateObject } from "./storage";
import { ensureVoiceProfiles } from "./voices";
import { mediaCapability } from "./media-capabilities";

export const VISUAL_CANON_CONFIRM = "RECORD_VISUAL_CANON";
export const VISUAL_CANON_LABEL = "IVORY Character Visual Canon v1.0";
export const VISUAL_CANON_FILE = "03_a_clean_studio_style_character_model_sheet_collage.png";
export const VISUAL_CANON_SHA256 = "29824c7173b3fe4a581a74bfbb3ba94be4741b71acdaa406ead68dd7925aadd3";

type Crop = { left: number; top: number; width: number; height: number };

const SHEET_CROPS: Record<string, Crop> = {
  ivory: { left: 6, top: 6, width: 506, height: 500 },
  rosie: { left: 519, top: 6, width: 498, height: 500 },
  romeo: { left: 6, top: 514, width: 718, height: 502 },
  cookie: { left: 731, top: 514, width: 799, height: 502 },
};

const MOCHI_DAILY: Crop[] = [
  { left: 1023, top: 46, width: 223, height: 245 },
  { left: 1245, top: 66, width: 284, height: 116 },
  { left: 1236, top: 296, width: 294, height: 194 },
];

const MOCHI_NINJA: Crop[] = [
  { left: 1028, top: 284, width: 212, height: 218 },
  { left: 1246, top: 182, width: 284, height: 109 },
];

export const CHARACTER_VISUAL_TRAITS = {
  ivory: {
    gender: "female",
    character: "Leader, elegant, sarcastic",
    colors: "Green cactus body, straw hat, pink flower, pink scarf, brown apron, terracotta pot",
    proportions: "Tallest of the cast, upright pot stance, wide hat brim",
    clothing: "Straw hat with a pink flower, pink scarf, brown florist apron",
    accessories: "Pale earring, terracotta pot",
    immutable: "Green cactus, straw hat with pink flower, pink scarf, brown apron, terracotta pot",
    relativeScale: "1.00",
  },
  rosie: {
    gender: "female",
    character: "Emotional, romantic, theatrical",
    colors: "Rose bloom head, green stem and leaves, pink ribbon",
    proportions: "Slightly shorter than Ivory, bloom head above a slender stem",
    clothing: "Pink ribbon on the stem",
    accessories: "Small green circular base",
    immutable: "Rose bloom head, face in the bloom, green stem and leaves, pink ribbon",
    relativeScale: "0.92",
  },
  mochi: {
    gender: "female",
    character: "Curious, playful, secret ninja",
    colors: "Cream fur, orange bow; ninja costume is black with red ribbons",
    proportions: "Smallest of the cast, round cat body",
    clothing: "Daily look wears an orange bow. Ninja look is a black costume with red ribbons.",
    accessories: "Orange bow in the daily look. Ninja costume may include practice swords.",
    immutable: "Cream cat, orange bow in daily costume, same cat in the ninja costume",
    relativeScale: "0.72",
  },
  romeo: {
    gender: "male",
    character: "Optimistic, romantic",
    colors: "Red heart body, white gloves, red bow, black limbs, red shoes",
    proportions: "Between Mochi and Ivory, heart-shaped body",
    clothing: "White gloves, red bow, black legs, red shoes",
    accessories: "Red bow",
    immutable: "Red heart body, black arms, white gloves, red bow, black legs, red shoes",
    relativeScale: "0.88",
  },
  cookie: {
    gender: "male",
    character: "Analyst, philosopher, strategist",
    colors: "Olive tree canopy, glasses, green vest, cream shirt, bow tie",
    proportions: "Near Ivory in height, tree canopy above the body",
    clothing: "Glasses, green vest, cream shirt, bow tie, trousers, brown shoes",
    accessories: "Pocket watch, raised teacup",
    immutable: "Olive tree, glasses, mustache, green vest, cream shirt, bow tie, pocket watch, teacup",
    relativeScale: "0.98",
  },
} as const;

async function cropPng(source: Buffer, box: Crop) {
  const meta = await sharp(source).metadata();
  const width = meta.width || 0;
  const height = meta.height || 0;
  if (box.left < 0 || box.top < 0 || box.left + box.width > width || box.top + box.height > height) {
    throw new AnimationStudioError("invalid_asset_size");
  }
  return sharp(source).extract(box).png().toBuffer();
}

async function compositeRegions(source: Buffer, regions: Crop[]) {
  const pieces = await Promise.all(regions.map((box) => cropPng(source, box)));
  const metas = await Promise.all(pieces.map((bytes) => sharp(bytes).metadata()));
  const width = Math.max(...metas.map((meta) => meta.width || 1));
  let top = 0;
  const layers = pieces.map((bytes, index) => {
    const layer = { input: bytes, left: 0, top };
    top += (metas[index]?.height || 1) + 8;
    return layer;
  });
  return sharp({
    create: {
      width,
      height: Math.max(1, top - 8),
      channels: 3,
      background: { r: 231, g: 226, b: 223 },
    },
  }).composite(layers).png().toBuffer();
}

async function registerDerived(input: {
  seriesId: string;
  characterKey: string;
  bytes: Buffer;
  view: string;
  notes: string;
  relativeScale: string;
  origin?: "original" | "candidate";
  staffId: string;
}) {
  const character = await prisma.animCharacter.findUnique({
    where: { seriesId_key: { seriesId: input.seriesId, key: input.characterKey } },
  });
  const asset = await storeUploadedAsset({
    seriesId: input.seriesId,
    characterId: character?.id,
    kind: "reference",
    mimeType: "image/png",
    bytes: input.bytes,
    source: "upload",
  });
  const latest = await prisma.animCharacterReference.findFirst({
    where: { seriesId: input.seriesId, characterKey: input.characterKey, view: input.view },
    orderBy: { version: "desc" },
  });
  return prisma.animCharacterReference.create({
    data: {
      seriesId: input.seriesId,
      characterId: character?.id || null,
      characterKey: input.characterKey,
      assetId: asset.id,
      origin: input.origin || "candidate",
      view: input.view,
      version: (latest?.version || 0) + 1,
      status: "candidate",
      sha256: asset.sha256,
      notes: input.notes.slice(0, 500),
      relativeScale: input.relativeScale,
      createdByStaffId: input.staffId,
    },
  });
}

export async function prepareCharacterVisualCanon(input: {
  seriesId: string;
  sourceAssetId: string;
  staffId: string;
  staff?: StaffAccess;
  confirm: string;
  sourceFileName?: string;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  if (input.confirm !== VISUAL_CANON_CONFIRM) throw new AnimationStudioError("import_confirmation_required");
  const source = await prisma.animAsset.findUnique({ where: { id: input.sourceAssetId } });
  if (!source || source.seriesId !== input.seriesId || source.visibility !== "private") {
    throw new AnimationStudioError("not_found");
  }
  const allowTestSheet = process.env.ANIMATION_STUDIO_CANON_TEST === "yes";
  if (source.sha256 !== VISUAL_CANON_SHA256 && !allowTestSheet) {
    throw new AnimationStudioError("canon_source_mismatch");
  }
  if (input.sourceFileName && input.sourceFileName !== VISUAL_CANON_FILE && !allowTestSheet) {
    throw new AnimationStudioError("canon_source_mismatch");
  }
  const existing = await prisma.animVisualCanon.findUnique({
    where: { seriesId_versionLabel: { seriesId: input.seriesId, versionLabel: VISUAL_CANON_LABEL } },
  });
  if (existing) return existing;

  const bytes = await readPrivateObject(source.storageKey);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== source.sha256) throw new AnimationStudioError("reference_changed");
  const meta = await sharp(bytes).metadata();
  if (!allowTestSheet && (meta.width !== 1536 || meta.height !== 1024)) {
    throw new AnimationStudioError("canon_source_mismatch");
  }

  const created = [];
  if (!allowTestSheet) {
    for (const key of ["ivory", "rosie", "romeo", "cookie"] as const) {
      const crop = await cropPng(bytes, SHEET_CROPS[key]!);
      created.push(await registerDerived({
        seriesId: input.seriesId,
        characterKey: key,
        bytes: crop,
        view: "hero",
        notes: `canon_v1 ${key}`,
        relativeScale: CHARACTER_VISUAL_TRAITS[key].relativeScale,
        staffId: input.staffId,
      }));
    }
    created.push(await registerDerived({
      seriesId: input.seriesId,
      characterKey: "mochi",
      bytes: await compositeRegions(bytes, MOCHI_DAILY),
      view: "costume",
      notes: "canon_v1 mochi daily costume",
      relativeScale: CHARACTER_VISUAL_TRAITS.mochi.relativeScale,
      staffId: input.staffId,
    }));
    created.push(await registerDerived({
      seriesId: input.seriesId,
      characterKey: "mochi",
      bytes: await compositeRegions(bytes, MOCHI_NINJA),
      view: "costume",
      notes: "canon_v1 mochi ninja costume",
      relativeScale: CHARACTER_VISUAL_TRAITS.mochi.relativeScale,
      staffId: input.staffId,
    }));

    const heroes = await Promise.all((["ivory", "rosie", "romeo", "cookie"] as const).map(async (key) => {
      const crop = await cropPng(bytes, SHEET_CROPS[key]!);
      return sharp(crop).resize({ height: 220 }).png().toBuffer();
    }));
    const mochiHero = await sharp(await cropPng(bytes, MOCHI_DAILY[0]!)).resize({ height: 220 }).png().toBuffer();
    const lineup = [heroes[0]!, heroes[1]!, mochiHero, heroes[2]!, heroes[3]!];
    const metas = await Promise.all(lineup.map((item) => sharp(item).metadata()));
    let left = 8;
    const layers = lineup.map((item, index) => {
      const layer = { input: item, left, top: 8 };
      left += (metas[index]?.width || 1) + 8;
      return layer;
    });
    const scaleBytes = await sharp({
      create: {
        width: Math.max(1, left),
        height: 236,
        channels: 3,
        background: { r: 255, g: 244, b: 235 },
      },
    }).composite(layers).png().toBuffer();
    const scaleAsset = await storeUploadedAsset({
      seriesId: input.seriesId,
      kind: "reference",
      mimeType: "image/png",
      bytes: scaleBytes,
      source: "upload",
    });
    for (const key of CAST_KEYS) {
      await registerDerived({
        seriesId: input.seriesId,
        characterKey: key,
        bytes: scaleBytes,
        view: "scale",
        notes: "canon_v1 shared scale comparison",
        relativeScale: CHARACTER_VISUAL_TRAITS[key].relativeScale,
        staffId: input.staffId,
      });
    }

    const historical = await prisma.animCharacterReference.findFirst({
      where: { seriesId: input.seriesId, characterKey: "ivory", origin: "original" },
      orderBy: { createdAt: "asc" },
    });
    if (historical) {
      await prisma.animCharacterReference.update({
        where: { id: historical.id },
        data: { notes: historical.notes || "historical_ivory_design" },
      });
    }

    await ensureVoiceProfiles(input.seriesId, input.staff);
    return prisma.animVisualCanon.create({
      data: {
        seriesId: input.seriesId,
        versionLabel: VISUAL_CANON_LABEL,
        sourceAssetId: source.id,
        sourceSha256: source.sha256,
        sourceFileName: VISUAL_CANON_FILE,
        status: "recorded",
        traits: JSON.stringify(CHARACTER_VISUAL_TRAITS),
        scaleAssetId: scaleAsset.id,
        createdByStaffId: input.staffId,
      },
    });
  }

  for (const key of CAST_KEYS) {
    created.push(await registerDerived({
      seriesId: input.seriesId,
      characterKey: key,
      bytes,
      view: "hero",
      notes: `canon_v1 ${key}`,
      relativeScale: CHARACTER_VISUAL_TRAITS[key].relativeScale,
      staffId: input.staffId,
    }));
  }
  await ensureVoiceProfiles(input.seriesId, input.staff);
  return prisma.animVisualCanon.create({
    data: {
      seriesId: input.seriesId,
      versionLabel: VISUAL_CANON_LABEL,
      sourceAssetId: source.id,
      sourceSha256: source.sha256,
      sourceFileName: input.sourceFileName || VISUAL_CANON_FILE,
      status: "recorded",
      traits: JSON.stringify(CHARACTER_VISUAL_TRAITS),
      createdByStaffId: input.staffId,
    },
  });
}

export async function listCharacterApproval(seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  const canon = await prisma.animVisualCanon.findUnique({
    where: { seriesId_versionLabel: { seriesId, versionLabel: VISUAL_CANON_LABEL } },
  });
  const references = await prisma.animCharacterReference.findMany({
    where: { seriesId },
    orderBy: { createdAt: "desc" },
    take: 120,
  });
  const characters = CAST_KEYS.map((key) => ({
    key,
    traits: CHARACTER_VISUAL_TRAITS[key],
    references: references.filter((reference) => reference.characterKey === key),
  }));
  const sourceCandidates = await prisma.animAsset.findMany({
    where: { seriesId, kind: "reference", visibility: "private" },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
  return { canon, characters, sourceCandidates, historical: references.filter((reference) => reference.origin === "original" && reference.characterKey === "ivory") };
}

export function firstShotGenerationPlan() {
  const capability = mediaCapability("wan-2.2-turbo-image-to-video");
  const durationSec = 5;
  const prompt = [
    "Vertical 9:16 cinematic 3D animation, 5 seconds.",
    "Use only the approved Ivory reference: green cactus, straw hat with a pink flower, pink scarf, brown florist apron, pale earring, terracotta pot.",
    "Keep the approved proportions, colors, clothing, and accessories. Do not change the design.",
    "The flower shop doors lock. The Sisters Flowers sign glows. Ivory comes to life and looks toward the door.",
    "No other character replaces Ivory. No text overlay.",
  ].join(" ");
  return {
    modelId: "wan-2.2-turbo-image-to-video",
    durationSec,
    aspectRatio: "9:16",
    prompt,
    paid: false as const,
    estimates: [
      { resolution: "480p", estimatedCostMicros: Number(capability?.estimateMicros({ durationSec, resolution: "480p" }) || 0) },
      { resolution: "720p", estimatedCostMicros: Number(capability?.estimateMicros({ durationSec, resolution: "720p" }) || 0) },
    ],
  };
}
