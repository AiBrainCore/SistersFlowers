import { prisma } from "@/lib/db";
import { AnimationStudioError } from "./errors";
import { mediaCapability } from "./media-capabilities";
import { requireSeriesAccess, type StaffAccess } from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";

export const PILOT_CAP_MICROS = BigInt(1_000_000);

export const IVORY_PILOT_PROMPT = [
  "Vertical 9:16 cinematic 3D animation, 5 seconds.",
  "Use only the approved Ivory reference: green cactus, straw hat with a pink flower, pink scarf, brown florist apron, pale earring, terracotta pot.",
  "Keep the approved proportions, colors, clothing, and accessories. Do not change the design.",
  "The flower shop doors lock. The Sisters Flowers sign glows. Ivory comes to life and looks toward the door.",
  "No other character replaces Ivory. No text overlay.",
].join(" ");

export const IVORY_PILOT_TRIALS = [
  { modelId: "wan-2.2-turbo-image-to-video", resolution: "480p" },
  { modelId: "wan-2.2-turbo-image-to-video", resolution: "720p" },
  { modelId: "h3-max-turbo-image-to-video", resolution: "480p" },
  { modelId: "h3-max-image-to-video", resolution: "480p" },
] as const;

/** First live trial: one Wan 2.2 Turbo 480p clip (~$0.05). */
export const FIRST_IVORY_SHOT = {
  modelId: "wan-2.2-turbo-image-to-video",
  resolution: "480p",
  durationSec: 5,
  aspectRatio: "9:16",
  shotKey: "ivory-pilot-wan22-480p",
  estimatedCostMicros: BigInt(50_000),
  maxCostMicros: BigInt(100_000),
} as const;

export type ComparisonItem = {
  modelId: string;
  resolution: string;
  estimatedCostMicros: number;
  resultAssetId: string;
  generationMs: number | null;
  scores: {
    consistency: number | null;
    expression: number | null;
    motion: number | null;
    artifacts: number | null;
    socialFit: number | null;
  };
};

export function ivoryPilotEstimates() {
  return IVORY_PILOT_TRIALS.map((trial) => {
    const capability = mediaCapability(trial.modelId);
    const estimatedCostMicros = Number(capability?.estimateMicros({ durationSec: 5, resolution: trial.resolution }) || 0);
    return {
      ...trial,
      provider: capability?.provider || "fal",
      billingUnit: capability?.billingUnit || "clip",
      durationSec: 5,
      aspectRatio: "9:16",
      estimatedCostMicros,
      pricingCheckedAt: capability?.pricingCheckedAt || "",
    };
  });
}

async function approvedIvoryReference(seriesId: string) {
  const reference = await prisma.animCharacterReference.findFirst({
    where: { seriesId, characterKey: "ivory", status: "approved", view: { not: "board" } },
    orderBy: { createdAt: "desc" },
  });
  if (!reference?.assetId) return { ready: false as const, reason: "ivory_reference_unapproved", reference: null, asset: null };
  const asset = await prisma.animAsset.findUnique({ where: { id: reference.assetId } });
  if (!asset || asset.seriesId !== seriesId || asset.visibility !== "private") {
    return { ready: false as const, reason: "reference_not_private", reference, asset: null };
  }
  if (!asset.approved) {
    return { ready: false as const, reason: "reference_not_approved_for_media", reference, asset };
  }
  if (asset.source === "mock") {
    return { ready: false as const, reason: "simulation_not_media", reference, asset };
  }
  const shared = await prisma.animCharacterReference.findMany({ where: { assetId: asset.id, seriesId } });
  const keys = new Set(shared.map((row) => row.characterKey).filter(Boolean));
  if (shared.some((row) => row.view === "board" && !row.characterKey) || keys.size > 1) {
    return { ready: false as const, reason: "shared_board_not_media", reference, asset };
  }
  return { ready: true as const, reason: "", reference, asset };
}

export async function previewIvoryPilot(seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  const reference = await approvedIvoryReference(seriesId);
  const trials = ivoryPilotEstimates();
  const estimatedCostMicros = trials.reduce((sum, trial) => sum + trial.estimatedCostMicros, 0);
  const permit = await prisma.animPilotPermit.findFirst({
    where: { seriesId, kind: "comparison" },
    orderBy: { createdAt: "desc" },
  });
  const comparison = await prisma.animModelComparison.findFirst({
    where: { seriesId },
    orderBy: { createdAt: "desc" },
  });
  return {
    prompt: IVORY_PILOT_PROMPT,
    durationSec: 5,
    aspectRatio: "9:16",
    trials,
    estimatedCostMicros,
    suggestedCapMicros: Number(PILOT_CAP_MICROS),
    capActive: false,
    paid: false as const,
    referenceReady: reference.ready,
    referenceReason: reference.reason,
    referenceAssetId: reference.asset?.id || "",
    referenceSha256: reference.asset?.sha256 || "",
    referencePrivate: reference.asset?.visibility === "private",
    permit,
    comparison,
  };
}

export async function prepareIvoryPilot(input: {
  seriesId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  const preview = await previewIvoryPilot(input.seriesId, input.staff);
  const existing = await prisma.animPilotPermit.findFirst({
    where: { seriesId: input.seriesId, kind: "comparison", status: "draft" },
    orderBy: { createdAt: "desc" },
  });
  const permit = existing || await prisma.animPilotPermit.create({
    data: {
      seriesId: input.seriesId,
      kind: "comparison",
      modelIds: JSON.stringify(preview.trials.map((trial) => `${trial.modelId}:${trial.resolution}`)),
      referenceAssetId: preview.referenceAssetId,
      referenceSha256: preview.referenceSha256,
      maxCostMicros: PILOT_CAP_MICROS,
      maxShots: preview.trials.length,
      estimatedCostMicros: BigInt(preview.estimatedCostMicros),
      status: "draft",
      createdByStaffId: input.staffId,
    },
  });
  const items: ComparisonItem[] = preview.trials.map((trial) => ({
    modelId: trial.modelId,
    resolution: trial.resolution,
    estimatedCostMicros: trial.estimatedCostMicros,
    resultAssetId: "",
    generationMs: null,
    scores: { consistency: null, expression: null, motion: null, artifacts: null, socialFit: null },
  }));
  const comparison = preview.comparison?.status === "draft"
    ? await prisma.animModelComparison.update({
        where: { id: preview.comparison.id },
        data: {
          prompt: preview.prompt,
          referenceAssetId: preview.referenceAssetId,
          referenceSha256: preview.referenceSha256,
          itemsJson: JSON.stringify(items),
        },
      })
    : await prisma.animModelComparison.create({
        data: {
          seriesId: input.seriesId,
          prompt: preview.prompt,
          referenceAssetId: preview.referenceAssetId,
          referenceSha256: preview.referenceSha256,
          status: "draft",
          itemsJson: JSON.stringify(items),
          createdByStaffId: input.staffId,
        },
      });
  return { permit, comparison, preview: await previewIvoryPilot(input.seriesId, input.staff) };
}

/** Owner approval records the limit. It does not enable paid generation or submit a request. */
export async function approvePilotPermit(input: {
  permitId: string;
  seriesId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const permit = await prisma.animPilotPermit.findUnique({ where: { id: input.permitId } });
  if (!permit || permit.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");
  if (permit.status !== "draft") throw new AnimationStudioError("invalid_transition");
  const settings = await requireAnimationStudioEnabled();
  if (settings.paidGenerationEnabled || settings.paidMediaEnabled) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  return prisma.animPilotPermit.update({
    where: { id: permit.id },
    data: { status: "approved", approvedByStaffId: input.staffId, approvedAt: new Date() },
  });
}

async function firstEpisodeForSeries(seriesId: string) {
  const episode = await prisma.animEpisode.findFirst({
    where: { season: { seriesId } },
    orderBy: [{ season: { number: "asc" } }, { number: "asc" }],
  });
  if (!episode) throw new AnimationStudioError("episode_missing");
  return episode;
}

/** Draft + approve a single-shot permit for Wan 2.2 Turbo 480p while paid flags stay off. */
export async function prepareFirstIvoryShotPermit(input: {
  seriesId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  const preview = await previewIvoryPilot(input.seriesId, input.staff);
  if (!preview.referenceReady || !preview.referenceAssetId || !preview.referenceSha256) {
    throw new AnimationStudioError(preview.referenceReason || "ivory_reference_unapproved");
  }
  const settings = await requireAnimationStudioEnabled();
  if (settings.paidGenerationEnabled || settings.paidMediaEnabled) {
    throw new AnimationStudioError("paid_must_stay_off_for_permit");
  }
  const modelKey = `${FIRST_IVORY_SHOT.modelId}:${FIRST_IVORY_SHOT.resolution}`;
  const existing = await prisma.animPilotPermit.findFirst({
    where: {
      seriesId: input.seriesId,
      kind: "single",
      status: { in: ["draft", "approved"] },
      consumedAt: null,
    },
    orderBy: { createdAt: "desc" },
  });
  if (existing) {
    const models = JSON.parse(existing.modelIds) as string[];
    if (models.length === 1 && models[0] === modelKey) return existing;
  }
  return prisma.animPilotPermit.create({
    data: {
      seriesId: input.seriesId,
      kind: "single",
      modelIds: JSON.stringify([modelKey]),
      referenceAssetId: preview.referenceAssetId,
      referenceSha256: preview.referenceSha256,
      maxCostMicros: FIRST_IVORY_SHOT.maxCostMicros,
      maxShots: 1,
      estimatedCostMicros: FIRST_IVORY_SHOT.estimatedCostMicros,
      status: "draft",
      createdByStaffId: input.staffId,
    },
  });
}

/**
 * Owner-only first live trial. Creates or reuses the paid Wan 480p draft, approves it,
 * and submits it to fal. Does not wait for the finished video — use finalize next.
 */
export async function runFirstIvoryShot(input: {
  seriesId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  const preview = await previewIvoryPilot(input.seriesId, input.staff);
  if (!preview.referenceReady || !preview.referenceAssetId) {
    throw new AnimationStudioError(preview.referenceReason || "ivory_reference_unapproved");
  }
  const { paidMediaCallsAllowed } = await import("./providers/fal");
  if (!(await paidMediaCallsAllowed())) throw new AnimationStudioError("paid_provider_disabled");

  await requireApprovedPilotPermit({
    seriesId: input.seriesId,
    modelId: FIRST_IVORY_SHOT.modelId,
    resolution: FIRST_IVORY_SHOT.resolution,
    referenceAssetId: preview.referenceAssetId,
    referenceSha256: preview.referenceSha256,
    estimatedCostMicros: FIRST_IVORY_SHOT.estimatedCostMicros,
  });

  const episode = await firstEpisodeForSeries(input.seriesId);
  const { createMediaGeneration, approveMediaGeneration, activatePaidMediaGeneration } = await import("./media-generation");
  const idempotencyKey = `ivory-first-shot-${input.seriesId}-wan22-480p-v1`;
  let request = await createMediaGeneration({
    seriesId: input.seriesId,
    episodeId: episode.id,
    shotKey: FIRST_IVORY_SHOT.shotKey,
    modelId: FIRST_IVORY_SHOT.modelId,
    prompt: IVORY_PILOT_PROMPT,
    referenceAssetId: preview.referenceAssetId,
    durationSec: FIRST_IVORY_SHOT.durationSec,
    aspectRatio: FIRST_IVORY_SHOT.aspectRatio,
    resolution: FIRST_IVORY_SHOT.resolution,
    idempotencyKey,
    staffId: input.staffId,
    staff: input.staff,
    paid: true,
  });
  if (!request) throw new AnimationStudioError("not_found");

  if (request.status === "draft" || request.status === "awaiting_approval") {
    request = await approveMediaGeneration({
      requestId: request.id,
      staffId: input.staffId,
      seriesId: input.seriesId,
      staff: input.staff,
    });
  }
  if (request.status === "approved_pending_activation") {
    request = await activatePaidMediaGeneration(request.id, {
      seriesId: input.seriesId,
      staff: input.staff,
    });
  }
  const permit = await requireApprovedPilotPermit({
    seriesId: input.seriesId,
    modelId: FIRST_IVORY_SHOT.modelId,
    resolution: FIRST_IVORY_SHOT.resolution,
    referenceAssetId: preview.referenceAssetId,
    referenceSha256: preview.referenceSha256,
    estimatedCostMicros: FIRST_IVORY_SHOT.estimatedCostMicros,
  });
  if (permit.kind === "single") await consumePilotPermit(permit.id);
  return request;
}

export async function requireApprovedPilotPermit(input: {
  seriesId: string;
  modelId: string;
  resolution: string;
  referenceAssetId: string;
  referenceSha256: string;
  estimatedCostMicros: bigint;
}) {
  const permits = await prisma.animPilotPermit.findMany({
    where: { seriesId: input.seriesId, status: "approved", consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  const match = permits.find((permit) => {
    if (permit.referenceAssetId !== input.referenceAssetId || permit.referenceSha256 !== input.referenceSha256) return false;
    if (input.estimatedCostMicros > permit.maxCostMicros) return false;
    const models = JSON.parse(permit.modelIds) as string[];
    if (permit.kind === "single") return models.length === 1 && models[0] === `${input.modelId}:${input.resolution}`;
    return models.includes(`${input.modelId}:${input.resolution}`);
  });
  if (!match) throw new AnimationStudioError("pilot_permit_required");
  return match;
}

export async function consumePilotPermit(permitId: string) {
  const updated = await prisma.animPilotPermit.updateMany({
    where: { id: permitId, status: "approved", consumedAt: null, kind: "single" },
    data: { status: "consumed", consumedAt: new Date() },
  });
  return updated.count;
}

export async function rateComparisonItem(input: {
  comparisonId: string;
  seriesId: string;
  modelId: string;
  resolution: string;
  scores: ComparisonItem["scores"];
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const comparison = await prisma.animModelComparison.findUnique({ where: { id: input.comparisonId } });
  if (!comparison || comparison.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");
  const items = JSON.parse(comparison.itemsJson || "[]") as ComparisonItem[];
  const item = items.find((row) => row.modelId === input.modelId && row.resolution === input.resolution);
  if (!item) throw new AnimationStudioError("not_found");
  if (!item.resultAssetId) throw new AnimationStudioError("comparison_result_missing");
  for (const value of Object.values(input.scores)) {
    if (value !== null && (!Number.isInteger(value) || value < 1 || value > 5)) {
      throw new AnimationStudioError("invalid_score");
    }
  }
  item.scores = input.scores;
  return prisma.animModelComparison.update({
    where: { id: comparison.id },
    data: { itemsJson: JSON.stringify(items) },
  });
}

export async function recordAmbiguousEvidence(input: {
  requestId: string;
  outcome: "found" | "absent";
  providerRequestId?: string;
  staffId: string;
}) {
  const { reconcilePaidMediaGeneration } = await import("./media-generation");
  if (input.outcome === "found" && !input.providerRequestId?.trim()) {
    throw new AnimationStudioError("provider_result_unverified");
  }
  return reconcilePaidMediaGeneration(input.requestId, {
    transport: {
      submit: async () => {
        throw new AnimationStudioError("paid_provider_disabled");
      },
      download: async () => {
        throw new AnimationStudioError("paid_provider_disabled");
      },
      lookup: async () => (
        input.outcome === "found"
          ? { outcome: "found" as const, requestId: input.providerRequestId!.trim() }
          : { outcome: "absent" as const }
      ),
    },
  });
}

/**
 * Owner one-click: pick/register an Ivory hero reference, approve it, and approve
 * the private asset for media. Does not enable paid generation and does not call fal.
 */
export async function prepareIvoryHeroForFirstShot(input: {
  seriesId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const series = await prisma.animSeries.findUnique({ where: { id: input.seriesId } });
  if (!series || series.slug !== "ivory") throw new AnimationStudioError("not_found");

  const already = await approvedIvoryReference(input.seriesId);
  if (already.ready && already.reference && already.asset) {
    return {
      alreadyReady: true as const,
      referenceId: already.reference.id,
      assetId: already.asset.id,
    };
  }

  const { registerCharacterReference, decideCharacterReference } = await import("./continuity-library");
  const { approveAssetForMedia } = await import("./media-generation");

  let reference = await prisma.animCharacterReference.findFirst({
    where: {
      seriesId: input.seriesId,
      characterKey: "ivory",
      view: { not: "board" },
      status: { in: ["candidate", "approved"] },
    },
    orderBy: [{ createdAt: "desc" }],
  });

  if (reference?.status === "approved") {
    // Prefer an approved non-board ivory ref if one exists.
  } else {
    const preferredCandidate = await prisma.animCharacterReference.findFirst({
      where: {
        seriesId: input.seriesId,
        characterKey: "ivory",
        view: { in: ["hero", "angle", "expression", "costume"] },
        status: "candidate",
      },
      orderBy: [{ view: "asc" }, { createdAt: "desc" }],
    });
    if (preferredCandidate) reference = preferredCandidate;
  }

  if (!reference?.assetId) {
    const ivoryCharacter = await prisma.animCharacter.findFirst({
      where: { seriesId: input.seriesId, key: "ivory" },
    });
    const assets = await prisma.animAsset.findMany({
      where: {
        seriesId: input.seriesId,
        visibility: "private",
        mimeType: { startsWith: "image/" },
        NOT: { source: "mock" },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    const preferredAsset =
      assets.find((asset) => ivoryCharacter && asset.characterId === ivoryCharacter.id)
      || assets.find((asset) => asset.kind === "reference")
      || assets[0];
    if (!preferredAsset) throw new AnimationStudioError("ivory_hero_image_missing");

    // Skip assets already locked as multi-character boards without a character key.
    const boardOnly = await prisma.animCharacterReference.findFirst({
      where: {
        seriesId: input.seriesId,
        assetId: preferredAsset.id,
        view: "board",
        characterKey: "",
      },
    });
    const assetId = boardOnly && assets.length > 1
      ? (assets.find((asset) => asset.id !== preferredAsset.id)?.id || preferredAsset.id)
      : preferredAsset.id;

    reference = await registerCharacterReference({
      seriesId: input.seriesId,
      assetId,
      characterKey: "ivory",
      view: "hero",
      origin: "candidate",
      notes: "Owner one-click prepare for first Wan shot",
      staffId: input.staffId,
      staff: input.staff,
    });
  }

  if (reference.status === "candidate") {
    reference = await decideCharacterReference({
      referenceId: reference.id,
      staffId: input.staffId,
      approve: true,
      seriesId: input.seriesId,
      staff: input.staff,
    });
  }

  if (!reference.assetId) throw new AnimationStudioError("ivory_hero_image_missing");
  await approveAssetForMedia({
    seriesId: input.seriesId,
    assetId: reference.assetId,
    staffId: input.staffId,
    staff: input.staff,
  });

  const ready = await approvedIvoryReference(input.seriesId);
  if (!ready.ready || !ready.reference || !ready.asset) {
    throw new AnimationStudioError(ready.reason || "ivory_reference_unapproved");
  }
  return {
    alreadyReady: false as const,
    referenceId: ready.reference.id,
    assetId: ready.asset.id,
  };
}
