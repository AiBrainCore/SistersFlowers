import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { canonicalCharacterKey } from "./creative";
import {
  requireEpisodeInSeries,
  requirePrivateSeriesAsset,
  requireSeriesAccess,
  requireSeriesCharacter,
  assertSameSeries,
  type StaffAccess,
} from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";

const VIEWS = new Set(["board", "hero", "angle", "expression", "costume", "scale"]);

export async function registerCharacterReference(input: {
  seriesId: string;
  assetId: string;
  characterKey?: string;
  characterId?: string;
  origin?: "original" | "candidate";
  view?: string;
  notes?: string;
  relativeScale?: string;
  staffId: string;
  staff?: StaffAccess;
  approve?: boolean;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  if (input.approve) throw new AnimationStudioError("candidate_not_approved");
  const asset = await requirePrivateSeriesAsset(input.assetId, input.seriesId);
  const characterKey = input.characterKey ? canonicalCharacterKey(input.characterKey) : "";
  let characterId: string | null = null;
  if (characterKey) {
    const character = await requireSeriesCharacter(input.seriesId, characterKey);
    if (input.characterId && input.characterId !== character.id) {
      throw new AnimationStudioError("unknown_character");
    }
    characterId = character.id;
  } else if (input.characterId) {
    const character = await prisma.animCharacter.findUnique({ where: { id: input.characterId } });
    if (!character || character.seriesId !== input.seriesId) throw new AnimationStudioError("unknown_character");
    characterId = character.id;
  }
  const view = VIEWS.has(input.view || "") ? input.view || "board" : "board";
  const latest = await prisma.animCharacterReference.findFirst({
    where: { seriesId: input.seriesId, characterKey, view },
    orderBy: { version: "desc" },
  });
  return prisma.animCharacterReference.create({
    data: {
      seriesId: input.seriesId,
      characterId,
      characterKey,
      assetId: asset.id,
      origin: input.origin === "original" ? "original" : "candidate",
      view,
      version: (latest?.version || 0) + 1,
      status: "candidate",
      sha256: asset.sha256,
      notes: (input.notes || "").slice(0, 500),
      relativeScale: (input.relativeScale || "").slice(0, 80),
      createdByStaffId: input.staffId,
    },
  });
}

export async function decideCharacterReference(input: {
  referenceId: string;
  staffId: string;
  approve: boolean;
  seriesId?: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  const reference = await prisma.animCharacterReference.findUnique({ where: { id: input.referenceId } });
  if (!reference || reference.status !== "candidate") throw new AnimationStudioError("not_found");
  assertSameSeries(input.seriesId, reference.seriesId);
  await requireSeriesAccess(reference.seriesId, input.staff);
  if (input.approve && !reference.characterKey) {
    throw new AnimationStudioError("owner_visual_selection_required");
  }
  if (input.approve && reference.view === "board" && !reference.characterKey) {
    throw new AnimationStudioError("owner_visual_selection_required");
  }
  if (input.approve) await requireSeriesCharacter(reference.seriesId, reference.characterKey);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${`${reference.seriesId}:${reference.characterKey}:${reference.view}`}))
    `;
    await tx.$queryRaw`SELECT "id" FROM "AnimCharacterReference" WHERE "id" = ${reference.id} FOR UPDATE`;
    if (input.approve) {
      await tx.$queryRaw`
        SELECT "id" FROM "AnimCharacterReference"
        WHERE "seriesId" = ${reference.seriesId}
          AND "characterKey" = ${reference.characterKey}
          AND "view" = ${reference.view}
        FOR UPDATE
      `;
      await tx.animCharacterReference.updateMany({
        where: {
          seriesId: reference.seriesId,
          characterKey: reference.characterKey,
          view: reference.view,
          status: "approved",
          id: { not: reference.id },
        },
        data: { status: "superseded" },
      });
    }
    const decided = await tx.animCharacterReference.updateMany({
      where: { id: reference.id, status: "candidate" },
      data: {
        status: input.approve ? "approved" : "rejected",
        decidedByStaffId: input.staffId,
        decidedAt: new Date(),
      },
    });
    if (decided.count !== 1) throw new AnimationStudioError("invalid_transition");
    return tx.animCharacterReference.findUniqueOrThrow({ where: { id: reference.id } });
  });
}

export async function assignShotCast(input: {
  seriesId: string;
  episodeId: string;
  shotKey: string;
  characterKey: string;
  referenceId?: string;
  costume?: string;
  expression?: string;
  pose?: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  await requireEpisodeInSeries(input.episodeId, input.seriesId);
  const characterKey = canonicalCharacterKey(input.characterKey);
  await requireSeriesCharacter(input.seriesId, characterKey);
  const shotKey = input.shotKey.trim().slice(0, 80);
  if (!shotKey) throw new AnimationStudioError("invalid_shot");
  if (input.referenceId) {
    const reference = await prisma.animCharacterReference.findUnique({ where: { id: input.referenceId } });
    if (!reference || reference.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");
    if (reference.characterKey && reference.characterKey !== characterKey) {
      throw new AnimationStudioError("reference_character_mismatch");
    }
  }
  return prisma.animShotCast.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      shotKey,
      characterKey,
      referenceId: input.referenceId || "",
      costume: (input.costume || "").slice(0, 120),
      expression: (input.expression || "").slice(0, 120),
      pose: (input.pose || "").slice(0, 120),
    },
  });
}

export async function checkShotContinuity(episodeId: string, shotKey: string) {
  await requireAnimationStudioEnabled();
  const casts = await prisma.animShotCast.findMany({ where: { episodeId, shotKey } });
  const findings: Array<{ code: string; detail: string }> = [];
  if (!casts.length) findings.push({ code: "missing_cast", detail: shotKey });
  for (const cast of casts) {
    if (cast.characterKey === "oliver" || /\boliver\b/i.test(cast.characterKey)) {
      findings.push({ code: "deprecated_oliver", detail: cast.characterKey });
    }
    const approved = await prisma.animCharacterReference.findFirst({
      where: { seriesId: cast.seriesId, characterKey: cast.characterKey, status: "approved" },
    });
    if (!approved) {
      findings.push({ code: "missing_approved_reference", detail: cast.characterKey });
    }
    if (cast.referenceId) {
      const assigned = await prisma.animCharacterReference.findUnique({ where: { id: cast.referenceId } });
      if (!assigned || assigned.seriesId !== cast.seriesId || assigned.status !== "approved") {
        findings.push({ code: "unapproved_reference", detail: cast.characterKey });
      } else if (assigned.characterKey && assigned.characterKey !== cast.characterKey) {
        findings.push({ code: "reference_character_mismatch", detail: cast.characterKey });
      }
    }
    if (cast.characterKey === "mochi" && cast.costume && !/bow|ninja/i.test(cast.costume)) {
      findings.push({ code: "costume_review", detail: "mochi" });
    }
  }
  return { findings, proposalOnly: true };
}

export async function recordVisualReview(input: {
  seriesId: string;
  episodeId: string;
  shotKey: string;
  generatedAssetId?: string;
  referenceId?: string;
  accept: boolean;
  reason?: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  await requireEpisodeInSeries(input.episodeId, input.seriesId);
  const shotKey = input.shotKey.trim().slice(0, 80);
  if (!shotKey) throw new AnimationStudioError("invalid_shot");
  if (input.generatedAssetId) {
    const asset = await requirePrivateSeriesAsset(input.generatedAssetId, input.seriesId);
    if (asset.episodeId && asset.episodeId !== input.episodeId) throw new AnimationStudioError("not_found");
  }
  if (input.referenceId) {
    const reference = await prisma.animCharacterReference.findUnique({ where: { id: input.referenceId } });
    if (!reference || reference.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");
  }
  if (input.accept && input.generatedAssetId) {
    const asset = await prisma.animAsset.findUnique({ where: { id: input.generatedAssetId } });
    if (asset?.source === "mock") throw new AnimationStudioError("simulation_not_media");
  }
  const previous = await prisma.animVisualReview.count({
    where: { episodeId: input.episodeId, shotKey, status: "rejected" },
  });
  return prisma.animVisualReview.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      shotKey,
      generatedAssetId: input.generatedAssetId || "",
      referenceId: input.referenceId || "",
      status: input.accept ? "accepted" : "rejected",
      reason: (input.reason || "").slice(0, 500),
      retryCount: input.accept ? previous : previous + 1,
      reviewedByStaffId: input.staffId,
    },
  });
}

export async function listReferenceLibrary(seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  const [references, reviews, casts] = await Promise.all([
    prisma.animCharacterReference.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 80 }),
    prisma.animVisualReview.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.animShotCast.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  return { references, reviews, casts };
}
