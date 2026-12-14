import { prisma } from "@/lib/db";
import { canonicalCharacterKey } from "./creative";
import { AnimationStudioError } from "./errors";
import { CAST_KEYS } from "./private-image-import";
import { requirePrivateSeriesAsset, requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";

export async function registerAnimationClip(input: {
  seriesId: string;
  characterKey: string;
  emotion?: string;
  action?: string;
  costume?: string;
  durationMs: number;
  assetId?: string;
  title?: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const characterKey = canonicalCharacterKey(input.characterKey);
  if (!(CAST_KEYS as readonly string[]).includes(characterKey)) throw new AnimationStudioError("unknown_character");
  if (!Number.isInteger(input.durationMs) || input.durationMs < 200 || input.durationMs > 15000) {
    throw new AnimationStudioError("unsupported_duration");
  }
  if (input.assetId) {
    const asset = await requirePrivateSeriesAsset(input.assetId, input.seriesId);
    if (asset.source === "mock") throw new AnimationStudioError("simulation_not_media");
  }
  return prisma.animAnimationClip.create({
    data: {
      seriesId: input.seriesId,
      characterKey,
      emotion: (input.emotion || "").slice(0, 40),
      action: (input.action || "").slice(0, 80),
      costume: (input.costume || "").slice(0, 40),
      durationMs: input.durationMs,
      assetId: input.assetId || "",
      title: (input.title || "").slice(0, 120),
      status: input.assetId ? "ready" : "draft",
      createdByStaffId: input.staffId,
    },
  });
}

export async function searchAnimationLibrary(input: {
  seriesId: string;
  characterKey?: string;
  emotion?: string;
  action?: string;
  minDurationMs?: number;
  maxDurationMs?: number;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const characterKey = input.characterKey ? canonicalCharacterKey(input.characterKey) : "";
  const clips = await prisma.animAnimationClip.findMany({
    where: {
      seriesId: input.seriesId,
      ...(characterKey ? { characterKey } : {}),
      ...(input.emotion ? { emotion: input.emotion } : {}),
      ...(input.action ? { action: { contains: input.action } } : {}),
      ...(input.minDurationMs || input.maxDurationMs
        ? {
            durationMs: {
              ...(input.minDurationMs ? { gte: input.minDurationMs } : {}),
              ...(input.maxDurationMs ? { lte: input.maxDurationMs } : {}),
            },
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  return {
    characters: CAST_KEYS.map((key) => ({
      characterKey: key,
      clips: clips.filter((clip) => clip.characterKey === key),
    })),
    clips,
  };
}

export async function reuseAnimationClip(input: {
  clipId: string;
  seriesId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const clip = await prisma.animAnimationClip.findUnique({ where: { id: input.clipId } });
  if (!clip || clip.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");
  if (!clip.assetId) throw new AnimationStudioError("missing_asset");
  const asset = await requirePrivateSeriesAsset(clip.assetId, input.seriesId);
  const updated = await prisma.animAnimationClip.update({
    where: { id: clip.id },
    data: { reuseCount: clip.reuseCount + 1 },
  });
  return { clip: updated, assetId: asset.id, paid: false };
}
