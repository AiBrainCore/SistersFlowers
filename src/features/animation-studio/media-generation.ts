import { createHash, randomUUID, timingSafeEqual } from "crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { captureBudget, releaseBudget, reserveBudget } from "./budget";
import { storeUploadedAsset } from "./catalog";
import { AnimationStudioError, BudgetExceededError, IdempotencyConflictError } from "./errors";
import { transitionJob } from "./jobs";
import { assertMediaRequestSupported, mediaCapability } from "./media-capabilities";
import { submitFalMedia } from "./providers/fal";
import { requireAnimationStudioEnabled } from "./settings";

const MAX_PROMPT = 2000;

export function hashMediaInput(input: {
  episodeId: string;
  shotKey: string;
  modelId: string;
  prompt: string;
  referenceSha256: string;
  durationSec: number;
  aspectRatio: string;
  resolution: string;
}) {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export function verifyMediaWebhook(secret: string, provided: string): boolean {
  if (!secret || !provided) return false;
  const a = Buffer.from(secret);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function createMediaGeneration(input: {
  seriesId: string;
  episodeId: string;
  shotKey: string;
  modelId: string;
  prompt: string;
  referenceAssetId?: string;
  durationSec: number;
  aspectRatio: string;
  resolution: string;
  idempotencyKey: string;
  staffId: string;
  paid?: boolean;
  retryLimit?: number;
}) {
  await requireAnimationStudioEnabled();
  const key = input.idempotencyKey.trim();
  if (key.length < 8 || key.length > 120) throw new AnimationStudioError("invalid_idempotency_key");
  const prompt = input.prompt.trim();
  if (!prompt || prompt.length > MAX_PROMPT) throw new AnimationStudioError("invalid_prompt");
  const shotKey = input.shotKey.trim().slice(0, 80);
  if (!shotKey) throw new AnimationStudioError("invalid_shot");
  const capability = mediaCapability(input.modelId);
  if (!capability) throw new AnimationStudioError("unknown_model");

  const episode = await prisma.animEpisode.findUnique({
    where: { id: input.episodeId },
    include: { season: true },
  });
  if (!episode || episode.season.seriesId !== input.seriesId) throw new AnimationStudioError("not_found");

  let referenceSha256 = "";
  if (input.referenceAssetId) {
    const asset = await prisma.animAsset.findUnique({ where: { id: input.referenceAssetId } });
    if (!asset || asset.seriesId !== input.seriesId || asset.visibility !== "private") {
      throw new AnimationStudioError("missing_asset");
    }
    referenceSha256 = asset.sha256;
  }
  const unsupported = assertMediaRequestSupported(capability, {
    durationSec: input.durationSec,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    hasReference: Boolean(referenceSha256),
  });
  if (unsupported) throw new AnimationStudioError(unsupported);

  const estimated = capability.estimateMicros({
    durationSec: input.durationSec,
    resolution: input.resolution,
  });
  const settings = await requireAnimationStudioEnabled();
  if (estimated > settings.shotLimitMicros) throw new BudgetExceededError("shot");

  const inputHash = hashMediaInput({
    episodeId: input.episodeId,
    shotKey,
    modelId: capability.id,
    prompt,
    referenceSha256,
    durationSec: input.durationSec,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
  });
  const existing = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
  if (existing) {
    if (existing.requestHash !== inputHash) throw new IdempotencyConflictError();
    return prisma.animMediaRequest.findUnique({ where: { jobId: existing.id } });
  }

  const paid = Boolean(input.paid) && capability.family !== "mock";
  const job = await prisma.animJob.create({
    data: {
      episodeId: input.episodeId,
      kind: capability.kind,
      status: paid ? "awaiting_approval" : "draft",
      idempotencyKey: key,
      requestHash: inputHash,
      provider: paid ? "fal" : "mock",
      paid,
      estimatedCostMicros: estimated,
      createdByStaffId: input.staffId,
      billedCostMicros: BigInt(0),
      costKind: paid ? "billed" : "internal",
      consentScope: paid ? `paid_media:${capability.id}:${input.episodeId}` : "",
    },
  });
  await prisma.animJobEvent.create({
    data: {
      jobId: job.id,
      fromStatus: "draft",
      toStatus: paid ? "awaiting_approval" : "draft",
      reason: "media_requires_approval",
    },
  });
  return prisma.animMediaRequest.create({
    data: {
      seriesId: input.seriesId,
      episodeId: input.episodeId,
      jobId: job.id,
      shotKey,
      kind: capability.kind,
      modelId: capability.id,
      modelVersion: capability.modelVersion,
      prompt,
      referenceAssetId: input.referenceAssetId || "",
      referenceSha256,
      inputHash,
      durationSec: input.durationSec,
      aspectRatio: input.aspectRatio,
      resolution: input.resolution,
      estimatedCostMicros: estimated,
      retryLimit: Math.min(5, Math.max(1, input.retryLimit || 3)),
      status: paid ? "awaiting_approval" : "draft",
      createdByStaffId: input.staffId,
    },
  });
}

export async function approveMediaGeneration(input: { requestId: string; staffId: string }) {
  await requireAnimationStudioEnabled();
  const request = await prisma.animMediaRequest.findUnique({ where: { id: input.requestId } });
  if (!request || (request.status !== "awaiting_approval" && request.status !== "draft")) {
    throw new AnimationStudioError("not_awaiting_approval");
  }
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  await prisma.animApproval.create({
    data: {
      kind: "paid_generation",
      targetType: "media_request",
      targetId: request.id,
      status: "approved",
      requestedByStaffId: request.createdByStaffId,
      decidedByStaffId: input.staffId,
      decidedAt: new Date(),
      note: request.modelId,
    },
  });
  if (job.paid) {
    await transitionJob(job.id, "approved_pending_activation", "owner_approved_paid_media_still_disabled", {
      errorCode: "paid_provider_disabled",
      errorMessage: "Paid media stays disabled until a later owner authorization",
    });
    return prisma.animMediaRequest.update({
      where: { id: request.id },
      data: { status: "approved_pending_activation" },
    });
  }
  await transitionJob(job.id, "queued", "owner_approved_mock_media");
  return prisma.animMediaRequest.update({
    where: { id: request.id },
    data: { status: "queued" },
  });
}

async function mockFrame(label: string) {
  return sharp({
    create: {
      width: 72,
      height: 128,
      channels: 3,
      background: { r: 194, g: 71, b: 18 },
    },
  })
    .png()
    .toBuffer()
    .then((bytes) => ({ bytes, label }));
}

export async function runMockMediaGeneration(requestId: string, options: { fail?: boolean } = {}) {
  await requireAnimationStudioEnabled();
  const request = await prisma.animMediaRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job || job.paid) throw new AnimationStudioError("paid_provider_disabled");
  if (request.status !== "queued") {
    throw new AnimationStudioError("invalid_transition");
  }

  const current = await prisma.animMediaRequest.findUniqueOrThrow({ where: { id: request.id } });
  await reserveBudget({
    jobId: job.id,
    episodeId: request.episodeId,
    amountMicros: request.estimatedCostMicros,
  });
  await transitionJob(job.id, "reserved", "budget_reserved", { reservedCostMicros: request.estimatedCostMicros });
  await transitionJob(job.id, "submitting", "mock_submit");
  await transitionJob(job.id, "submitted", "mock_accepted", { providerJobId: `mock_${randomUUID().slice(0, 12)}`, submittedAt: new Date() });

  if (options.fail) {
    await transitionJob(job.id, "failed", "mock_failed", {
      errorCode: "provider_failed",
      errorMessage: "Mock generation failed",
      finishedAt: new Date(),
    });
    await releaseBudget(job.id);
    return prisma.animMediaRequest.update({
      where: { id: request.id },
      data: { status: "failed", errorCode: "provider_failed" },
    });
  }

  const frame = await mockFrame(current.shotKey);
  const asset = await storeUploadedAsset({
    seriesId: request.seriesId,
    episodeId: request.episodeId,
    kind: request.kind === "generate_video" ? "frame" : "frame",
    mimeType: "image/png",
    bytes: frame.bytes,
    source: "mock",
  });
  await captureBudget(job.id, request.estimatedCostMicros);
  await transitionJob(job.id, "running", "mock_running");
  await transitionJob(job.id, "succeeded", "mock_succeeded", {
    outputAssetId: asset.id,
    actualCostMicros: request.estimatedCostMicros,
    billedCostMicros: BigInt(0),
    finishedAt: new Date(),
  });
  return prisma.animMediaRequest.update({
    where: { id: request.id },
    data: {
      status: "succeeded",
      outputAssetId: asset.id,
      actualCostMicros: request.estimatedCostMicros,
    },
  });
}

export async function retryMediaGeneration(input: { requestId: string; staffId: string; idempotencyKey: string }) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: input.requestId } });
  if (!request || request.status !== "failed") throw new AnimationStudioError("invalid_transition");
  if (request.retryCount >= request.retryLimit) throw new AnimationStudioError("retry_limit");
  const created = await createMediaGeneration({
    seriesId: request.seriesId,
    episodeId: request.episodeId,
    shotKey: request.shotKey,
    modelId: request.modelId,
    prompt: request.prompt,
    referenceAssetId: request.referenceAssetId || undefined,
    durationSec: request.durationSec,
    aspectRatio: request.aspectRatio,
    resolution: request.resolution,
    idempotencyKey: input.idempotencyKey,
    staffId: input.staffId,
    paid: false,
    retryLimit: request.retryLimit,
  });
  if (!created) return created;
  return prisma.animMediaRequest.update({
    where: { id: created.id },
    data: { retryCount: request.retryCount + 1 },
  });
}

export async function activatePaidMediaGeneration(requestId: string) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  await submitFalMedia({
    modelId: request.modelId,
    prompt: request.prompt,
    durationSec: request.durationSec,
    aspectRatio: request.aspectRatio,
    resolution: request.resolution,
  });
  return request;
}

export async function cancelMediaGeneration(requestId: string) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  if (!["succeeded", "failed", "cancelled", "rejected"].includes(job.status)) {
    const { cancelJob } = await import("./jobs");
    await cancelJob(job.id);
  }
  return prisma.animMediaRequest.update({
    where: { id: request.id },
    data: { status: "cancelled" },
  });
}

export async function listMediaRequests(seriesId: string) {
  await requireAnimationStudioEnabled();
  return prisma.animMediaRequest.findMany({
    where: { seriesId },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
}

export async function episodeMediaSpend(episodeId: string) {
  const rows = await prisma.animMediaRequest.findMany({
    where: { episodeId, status: "succeeded" },
    select: { actualCostMicros: true, estimatedCostMicros: true },
  });
  return rows.reduce((sum, row) => sum + (row.actualCostMicros ?? row.estimatedCostMicros), BigInt(0));
}
