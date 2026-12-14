import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { canonicalCharacterKey } from "./creative";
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
  approve?: boolean;
}) {
  await requireAnimationStudioEnabled();
  if (input.approve) throw new AnimationStudioError("candidate_not_approved");
  const asset = await prisma.animAsset.findUnique({ where: { id: input.assetId } });
  if (!asset || asset.seriesId !== input.seriesId || asset.visibility !== "private") {
    throw new AnimationStudioError("missing_asset");
  }
  const characterKey = input.characterKey ? canonicalCharacterKey(input.characterKey) : "";
  const view = VIEWS.has(input.view || "") ? input.view || "board" : "board";
  const latest = await prisma.animCharacterReference.findFirst({
    where: { seriesId: input.seriesId, characterKey, view },
    orderBy: { version: "desc" },
  });
  return prisma.animCharacterReference.create({
    data: {
      seriesId: input.seriesId,
      characterId: input.characterId || null,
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
}) {
  await requireAnimationStudioEnabled();
  const reference = await prisma.animCharacterReference.findUnique({ where: { id: input.referenceId } });
  if (!reference || reference.status !== "candidate") throw new AnimationStudioError("not_found");
  if (input.approve && reference.view === "board" && !reference.characterKey) {
    throw new AnimationStudioError("owner_visual_selection_required");
  }
  if (input.approve) {
    await prisma.animCharacterReference.updateMany({
      where: {
        seriesId: reference.seriesId,
        characterKey: reference.characterKey,
        view: reference.view,
        status: "approved",
        id: { not: reference.id },
      },
      data: { status: "superseded" },
    });
    await prisma.animAsset.update({
      where: { id: reference.assetId },
      data: { approved: true },
    });
  }
  return prisma.animCharacterReference.update({
    where: { id: reference.id },
    data: {
      status: input.approve ? "approved" : "rejected",
      decidedByStaffId: input.staffId,
      decidedAt: new Date(),
    },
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
}) {
  await requireAnimationStudioEnabled();
  return prisma.animShotCast.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      shotKey: input.shotKey.slice(0, 80),
      characterKey: canonicalCharacterKey(input.characterKey),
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
      if (!assigned || assigned.status !== "approved") {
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
}) {
  await requireAnimationStudioEnabled();
  const previous = await prisma.animVisualReview.count({
    where: { episodeId: input.episodeId, shotKey: input.shotKey, status: "rejected" },
  });
  return prisma.animVisualReview.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      shotKey: input.shotKey.slice(0, 80),
      generatedAssetId: input.generatedAssetId || "",
      referenceId: input.referenceId || "",
      status: input.accept ? "accepted" : "rejected",
      reason: (input.reason || "").slice(0, 500),
      retryCount: input.accept ? previous : previous + 1,
      reviewedByStaffId: input.staffId,
    },
  });
}

export async function listReferenceLibrary(seriesId: string) {
  await requireAnimationStudioEnabled();
  const [references, reviews, casts] = await Promise.all([
    prisma.animCharacterReference.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 80 }),
    prisma.animVisualReview.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 40 }),
    prisma.animShotCast.findMany({ where: { seriesId }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  return { references, reviews, casts };
}
