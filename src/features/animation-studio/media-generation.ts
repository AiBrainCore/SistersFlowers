import { createHash, randomUUID, timingSafeEqual } from "crypto";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { captureBudget, captureBudgetAllowingOverrun, releaseBudget, reserveBudget } from "./budget";
import { issueProviderAssetUrl, revokeProviderAssetGrants } from "./provider-assets";
import { storeUploadedAsset } from "./catalog";
import { AnimationStudioError, BudgetExceededError, IdempotencyConflictError } from "./errors";
import { transitionJob } from "./jobs";
import { assertMediaRequestSupported, mediaCapability } from "./media-capabilities";
import { downloadFalResult, paidMediaCallsAllowed, submitFalMedia } from "./providers/fal";
import { readFalMediaResult } from "./providers/fal-result";
import { uploadPrivateBytesToFal } from "./providers/fal-storage";
import {
  assertSameSeries,
  requireEpisodeInSeries,
  requirePrivateSeriesAsset,
  requireSeriesAccess,
  type StaffAccess,
} from "./series-access";
import { requireAnimationStudioEnabled } from "./settings";

const MAX_PROMPT = 2000;

export type PaidMediaResult = {
  requestId: string;
  resultUrl: string;
  costMicros: bigint;
};

export type PaidMediaLookup =
  | { outcome: "found"; requestId: string }
  | { outcome: "absent" }
  | { outcome: "unknown" };

export type PaidMediaTransport = {
  submit: (input: {
    modelId: string;
    prompt: string;
    imageUrl?: string;
    durationSec: number;
    aspectRatio: string;
    resolution: string;
    idempotencyKey?: string;
  }) => Promise<{ requestId: string }>;
  download: typeof downloadFalResult;
  result?: (providerJobId: string) => Promise<PaidMediaResult>;
  lookup?: (idempotencyKey: string) => Promise<PaidMediaLookup>;
  upload?: (input: { bytes: Buffer; mimeType: string; sha256: string }) => Promise<{ url: string }>;
};

export function hashMediaInput(input: {
  episodeId: string;
  shotKey: string;
  modelId: string;
  modelVersion: string;
  endpoint: string;
  prompt: string;
  referenceSha256: string;
  durationSec: number;
  aspectRatio: string;
  resolution: string;
  paid: boolean;
  retryOfId: string;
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

export function mediaOutputQualifiesAsVideo(input: {
  simulation: boolean;
  mimeType: string;
  source: string;
}): boolean {
  if (input.simulation || input.source === "mock") return false;
  return input.mimeType === "video/mp4";
}

async function approvedReferenceForShot(seriesId: string, episodeId: string, shotKey: string, assetId: string) {
  const casts = await prisma.animShotCast.findMany({ where: { seriesId, episodeId, shotKey } });
  if (!casts.length) return;
  for (const cast of casts) {
    if (!cast.referenceId) throw new AnimationStudioError("missing_approved_reference");
    const reference = await prisma.animCharacterReference.findUnique({ where: { id: cast.referenceId } });
    if (!reference || reference.seriesId !== seriesId || reference.status !== "approved") {
      throw new AnimationStudioError("unapproved_reference");
    }
    if (reference.characterKey && reference.characterKey !== cast.characterKey) {
      throw new AnimationStudioError("reference_character_mismatch");
    }
  }
  const assigned = await prisma.animCharacterReference.findMany({
    where: { id: { in: casts.map((cast) => cast.referenceId).filter(Boolean) } },
  });
  if (!assigned.some((reference) => reference.assetId === assetId)) {
    throw new AnimationStudioError("reference_not_assigned");
  }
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
  staff?: StaffAccess;
  paid?: boolean;
  retryLimit?: number;
  retryOfId?: string;
  retryCount?: number;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const key = input.idempotencyKey.trim();
  if (key.length < 8 || key.length > 120) throw new AnimationStudioError("invalid_idempotency_key");
  const prompt = input.prompt.trim();
  if (!prompt || prompt.length > MAX_PROMPT) throw new AnimationStudioError("invalid_prompt");
  const shotKey = input.shotKey.trim().slice(0, 80);
  if (!shotKey) throw new AnimationStudioError("invalid_shot");
  const capability = mediaCapability(input.modelId);
  if (!capability) throw new AnimationStudioError("unknown_model");

  await requireEpisodeInSeries(input.episodeId, input.seriesId);

  let referenceSha256 = "";
  if (input.referenceAssetId) {
    const asset = await requirePrivateSeriesAsset(input.referenceAssetId, input.seriesId);
    if (!asset.approved) throw new AnimationStudioError("reference_not_approved_for_media");
    referenceSha256 = asset.sha256;
    await approvedReferenceForShot(input.seriesId, input.episodeId, shotKey, asset.id);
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

  const paid = Boolean(input.paid) && capability.family !== "mock";
  if (paid && !capability.pricingVerified) throw new AnimationStudioError("pricing_unverified");
  if (paid) {
    const blocked = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "AnimBudgetReservation"
      WHERE "episodeId" = ${input.episodeId}
        AND "status" = 'captured'
        AND "capturedMicros" > "amountMicros"
      LIMIT 1
    `;
    if (blocked.length) throw new AnimationStudioError("cost_overrun_blocked");
  }
  const retryOfId = input.retryOfId || "";
  const inputHash = hashMediaInput({
    episodeId: input.episodeId,
    shotKey,
    modelId: capability.id,
    modelVersion: capability.modelVersion,
    endpoint: capability.endpoint,
    prompt,
    referenceSha256,
    durationSec: input.durationSec,
    aspectRatio: input.aspectRatio,
    resolution: input.resolution,
    paid,
    retryOfId,
  });
  const existing = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
  if (existing) {
    if (existing.requestHash !== inputHash) throw new IdempotencyConflictError();
    return prisma.animMediaRequest.findUnique({ where: { jobId: existing.id } });
  }

  const snapshot = JSON.stringify({
    assetId: input.referenceAssetId || "",
    sha256: referenceSha256,
    modelVersion: capability.modelVersion,
    endpoint: capability.endpoint,
    paid,
  });

  try {
    return await prisma.$transaction(async (tx) => {
      const job = await tx.animJob.create({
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
      await tx.animJobEvent.create({
        data: {
          jobId: job.id,
          fromStatus: "draft",
          toStatus: paid ? "awaiting_approval" : "draft",
          reason: "media_requires_approval",
        },
      });
      return tx.animMediaRequest.create({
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
          retryCount: input.retryCount || 0,
          retryOfId,
          status: paid ? "awaiting_approval" : "draft",
          simulation: capability.family === "mock",
          providerEndpoint: capability.endpoint,
          referenceSnapshot: snapshot,
          createdByStaffId: input.staffId,
        },
      });
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      const raced = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
      if (raced && raced.requestHash === inputHash) {
        return prisma.animMediaRequest.findUnique({ where: { jobId: raced.id } });
      }
      throw new IdempotencyConflictError();
    }
    throw error;
  }
}

export async function approveMediaGeneration(input: {
  requestId: string;
  staffId: string;
  seriesId?: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  const request = await prisma.animMediaRequest.findUnique({ where: { id: input.requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  assertSameSeries(input.seriesId, request.seriesId);
  await requireSeriesAccess(request.seriesId, input.staff);
  if (request.status !== "awaiting_approval" && request.status !== "draft") {
    throw new AnimationStudioError("not_awaiting_approval");
  }
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  const nextStatus = job.paid ? "approved_pending_activation" : "queued";
  const claimed = await prisma.animMediaRequest.updateMany({
    where: { id: request.id, status: request.status },
    data: { status: nextStatus },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("not_awaiting_approval");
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
  } else {
    await transitionJob(job.id, "queued", "owner_approved_mock_media");
  }
  return prisma.animMediaRequest.findUniqueOrThrow({ where: { id: request.id } });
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
  const claimed = await prisma.animMediaRequest.updateMany({
    where: { id: request.id, status: "queued" },
    data: { status: "running" },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("invalid_transition");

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
      data: { status: "failed", errorCode: "provider_failed", simulation: true },
    });
  }

  const frame = await mockFrame(request.shotKey);
  const asset = await storeUploadedAsset({
    seriesId: request.seriesId,
    episodeId: request.episodeId,
    kind: "frame",
    mimeType: "image/png",
    bytes: frame.bytes,
    source: "mock",
  });
  await captureBudget(job.id, request.estimatedCostMicros);
  await transitionJob(job.id, "running", "mock_running");
  await transitionJob(job.id, "succeeded", "mock_simulation_succeeded", {
    outputAssetId: asset.id,
    actualCostMicros: request.estimatedCostMicros,
    billedCostMicros: BigInt(0),
    finishedAt: new Date(),
  });
  return prisma.animMediaRequest.update({
    where: { id: request.id },
    data: {
      status: "succeeded",
      simulation: true,
      outputAssetId: asset.id,
      actualCostMicros: request.estimatedCostMicros,
      billedCostMicros: BigInt(0),
    },
  });
}

export async function retryMediaGeneration(input: {
  requestId: string;
  staffId: string;
  idempotencyKey: string;
  seriesId?: string;
  staff?: StaffAccess;
}) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: input.requestId } });
  if (!request || request.status !== "failed") throw new AnimationStudioError("invalid_transition");
  assertSameSeries(input.seriesId, request.seriesId);
  await requireSeriesAccess(request.seriesId, input.staff);
  if (request.retryCount >= request.retryLimit) throw new AnimationStudioError("retry_limit");
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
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
    staff: input.staff,
    paid: Boolean(job?.paid),
    retryLimit: request.retryLimit,
    retryOfId: request.id,
    retryCount: request.retryCount + 1,
  });
  return created;
}

async function assertPinnedReference(request: { referenceAssetId: string; referenceSha256: string; seriesId: string; referenceSnapshot: string }) {
  if (!request.referenceAssetId) throw new AnimationStudioError("reference_required");
  const asset = await requirePrivateSeriesAsset(request.referenceAssetId, request.seriesId);
  if (asset.sha256 !== request.referenceSha256) throw new AnimationStudioError("reference_changed");
  const snapshot = JSON.parse(request.referenceSnapshot || "{}") as { sha256?: string; assetId?: string };
  if (snapshot.sha256 !== request.referenceSha256 || snapshot.assetId !== request.referenceAssetId) {
    throw new AnimationStudioError("reference_changed");
  }
  return asset;
}

export async function activatePaidMediaGeneration(
  requestId: string,
  options: { transport?: PaidMediaTransport; seriesId?: string; staff?: StaffAccess } = {},
) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  assertSameSeries(options.seriesId, request.seriesId);
  await requireSeriesAccess(request.seriesId, options.staff);
  if (request.status !== "approved_pending_activation") throw new AnimationStudioError("invalid_transition");
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job?.paid) throw new AnimationStudioError("paid_provider_disabled");
  const capability = mediaCapability(request.modelId);
  if (!capability || !capability.pricingVerified) throw new AnimationStudioError("pricing_unverified");
  const asset = await assertPinnedReference(request);

  const testTransport = Boolean(options.transport) && process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT === "yes";
  if (!testTransport && !(await paidMediaCallsAllowed())) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  if (!testTransport) {
    const { requireApprovedPilotPermit } = await import("./pilot");
    await requireApprovedPilotPermit({
      seriesId: request.seriesId,
      modelId: request.modelId,
      resolution: request.resolution,
      referenceAssetId: request.referenceAssetId,
      referenceSha256: request.referenceSha256,
      estimatedCostMicros: request.estimatedCostMicros,
    });
  }
  if (job.providerJobId) return request;

  // Mint a short-lived grant URL when origin/secret resolve (site URL / secrets key fallbacks).
  // Live fal submit prefers fal CDN upload below so workers do not crawl private studio storage.
  let preparedUrl = "";
  try {
    preparedUrl = await issueProviderAssetUrl({
      assetId: request.referenceAssetId,
      requestId: request.id,
      seriesId: request.seriesId,
      expectedSha256: request.referenceSha256,
    });
  } catch (error) {
    if (!(error instanceof AnimationStudioError && error.code === "reference_url_unavailable")) throw error;
    // Test transports still require a grant URL; live fal can continue via CDN upload.
    if (testTransport && !options.transport?.upload) throw error;
  }

  const claimed = await prisma.animMediaRequest.updateMany({
    where: { id: request.id, status: "approved_pending_activation" },
    data: { status: "queued" },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("invalid_transition");
  const queued = await prisma.animJob.updateMany({
    where: { id: job.id, status: "approved_pending_activation", paid: true },
    data: { status: "queued", errorCode: null, errorMessage: null },
  });
  if (queued.count !== 1) throw new AnimationStudioError("invalid_transition");
  await prisma.animJobEvent.create({
    data: {
      jobId: job.id,
      fromStatus: "approved_pending_activation",
      toStatus: "queued",
      reason: "paid_media_activation_queued",
    },
  });
  await reserveBudget({
    jobId: job.id,
    episodeId: request.episodeId,
    amountMicros: request.estimatedCostMicros,
  });
  await transitionJob(job.id, "reserved", "budget_reserved", { reservedCostMicros: request.estimatedCostMicros });
  await transitionJob(job.id, "submitting", "paid_media_submit");

  const submit = options.transport?.submit ?? submitFalMedia;
  let imageUrl = preparedUrl;
  try {
    if (options.transport?.upload) {
      const { readPrivateObject } = await import("./storage");
      const bytes = await readPrivateObject(asset.storageKey);
      const uploaded = await options.transport.upload({ bytes, mimeType: asset.mimeType, sha256: asset.sha256 });
      if (!uploaded.url.startsWith("https://")) throw new AnimationStudioError("reference_url_unavailable");
      imageUrl = uploaded.url;
    } else if (!testTransport) {
      // Private disk → fal CDN only. Studio storage stays private (no public bucket).
      const { readPrivateObject } = await import("./storage");
      const bytes = await readPrivateObject(asset.storageKey);
      const uploaded = await uploadPrivateBytesToFal({
        bytes,
        mimeType: asset.mimeType,
        fileName: `${asset.id}.png`,
      });
      imageUrl = uploaded.url;
    }
    if (!imageUrl.startsWith("https://") || imageUrl.includes("private-asset:")) {
      throw new AnimationStudioError("reference_url_unavailable");
    }
    const submitted = await submit({
      modelId: request.modelId,
      prompt: request.prompt,
      imageUrl,
      durationSec: request.durationSec,
      aspectRatio: request.aspectRatio,
      resolution: request.resolution,
      idempotencyKey: job.idempotencyKey,
    });
    await prisma.animJob.update({
      where: { id: job.id },
      data: { providerJobId: submitted.requestId, submittedAt: new Date() },
    });
    await transitionJob(job.id, "submitted", "paid_media_accepted", {
      providerJobId: submitted.requestId,
      submittedAt: new Date(),
    });
    return prisma.animMediaRequest.update({
      where: { id: request.id },
      data: { status: "submitted" },
    });
  } catch (error) {
    if (error instanceof AnimationStudioError && error.code === "reference_url_unavailable") {
      await revokeProviderAssetGrants(request.id);
    }
    await transitionJob(job.id, "ambiguous", "paid_media_submit_ambiguous", {
      errorCode: "ambiguous_submission",
      errorMessage: "Provider submission did not finish; reconciliation required",
      leaseUntil: null,
    });
    await prisma.animMediaRequest.update({
      where: { id: request.id },
      data: { status: "ambiguous", errorCode: "ambiguous_submission" },
    });
    throw error;
  }
}

export async function recordMediaWebhook(raw: string) {
  let payload: { eventId?: string; request_id?: string; requestId?: string; status?: string };
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    throw new AnimationStudioError("invalid_payload");
  }
  const providerJobId = String(payload.request_id || payload.requestId || "").trim();
  const eventId = String(payload.eventId || `${providerJobId}:${payload.status || "event"}`).trim();
  if (!providerJobId || !eventId) throw new AnimationStudioError("invalid_payload");
  const payloadHash = createHash("sha256").update(raw).digest("hex");
  try {
    await prisma.animWebhookEvent.create({
      data: { provider: "fal", eventId: eventId.slice(0, 120), payloadHash },
    });
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      const existing = await prisma.animWebhookEvent.findUnique({
        where: { provider_eventId: { provider: "fal", eventId: eventId.slice(0, 120) } },
      });
      if (!existing || existing.payloadHash !== payloadHash) {
        throw new AnimationStudioError("webhook_payload_mismatch");
      }
      return { duplicate: true, correlated: true, paid: false };
    }
    throw error;
  }
  const job = await prisma.animJob.findFirst({ where: { provider: "fal", providerJobId } });
  if (!job) return { duplicate: false, correlated: false, paid: false };
  await prisma.animJobEvent.create({
    data: {
      jobId: job.id,
      fromStatus: job.status,
      toStatus: job.status,
      reason: `webhook:${String(payload.status || "received").slice(0, 80)}`,
    },
  });
  return { duplicate: false, correlated: true, paid: false, jobId: job.id, status: payload.status || "" };
}

export async function finalizePaidMediaGeneration(input: {
  requestId: string;
  resultUrl?: string;
  actualCostMicros?: bigint;
  transport?: PaidMediaTransport;
}) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: input.requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job?.paid || !job.providerJobId) throw new AnimationStudioError("not_found");
  if (request.status === "succeeded" && request.outputAssetId) return request;
  const testTransport = Boolean(input.transport) && process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT === "yes";
  if (!testTransport && !(await paidMediaCallsAllowed())) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  if (testTransport && !input.transport?.result) throw new AnimationStudioError("provider_result_unverified");
  if (!testTransport && input.transport?.result) throw new AnimationStudioError("provider_result_unverified");

  const claimed = await prisma.animMediaRequest.updateMany({
    where: { id: request.id, status: { in: ["submitted", "running"] } },
    data: { status: "finalizing" },
  });
  if (claimed.count !== 1) {
    const current = await prisma.animMediaRequest.findUniqueOrThrow({ where: { id: request.id } });
    if (current.status === "succeeded" && current.outputAssetId) return current;
    throw new AnimationStudioError("already_finalized");
  }

  try {
    const verified = testTransport && input.transport?.result
      ? await input.transport.result(job.providerJobId)
      : await readFalMediaResult({
          modelId: request.modelId,
          requestId: job.providerJobId,
          endpoint: request.providerEndpoint,
          // API-scoped fal keys often cannot read billing-events; keep the video with the reservation.
          fallbackCostMicros: request.estimatedCostMicros,
        });
    if (!verified || verified.requestId !== job.providerJobId || !verified.resultUrl.startsWith("https://")) {
      throw new AnimationStudioError("provider_result_unverified");
    }
    if (typeof verified.costMicros !== "bigint" || verified.costMicros < BigInt(0)) {
      throw new AnimationStudioError("provider_cost_unverified");
    }
    const unusual = verified.costMicros > request.estimatedCostMicros * BigInt(4);
    if (unusual) {
      await captureBudgetAllowingOverrun(job.id, verified.costMicros);
      await prisma.animMediaRequest.update({
        where: { id: request.id },
        data: {
          actualCostMicros: verified.costMicros,
          billedCostMicros: verified.costMicros,
          errorCode: "cost_overrun",
        },
      });
      const existingReview = await prisma.animApproval.findFirst({
        where: { kind: "cost_overrun", targetId: request.id, status: "pending" },
      });
      if (!existingReview) {
        await prisma.animApproval.create({
          data: {
            kind: "cost_overrun",
            targetType: "media_request",
            targetId: request.id,
            status: "pending",
            requestedByStaffId: request.createdByStaffId,
            note: "Provider charge exceeded four times the estimate. The billed amount is recorded for manual review.",
          },
        });
      }
    }
    const currentJob = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    if (currentJob.status === "submitted") await transitionJob(job.id, "running", "paid_media_running");
    const running = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    if (running.status === "running") await transitionJob(job.id, "downloading", "paid_media_download");
    const download = input.transport?.download ?? downloadFalResult;
    const file = await download(verified.resultUrl);
    if (!testTransport && file.mimeType !== "video/mp4") {
      throw new AnimationStudioError("unsupported_media");
    }
    if (file.bytes.byteLength <= 0 || file.bytes.byteLength > 25 * 1024 * 1024) {
      throw new AnimationStudioError("invalid_asset_size");
    }
    const asset = await storeUploadedAsset({
      seriesId: request.seriesId,
      episodeId: request.episodeId,
      kind: file.mimeType === "video/mp4" ? "render" : "frame",
      mimeType: file.mimeType,
      bytes: file.bytes,
      source: "download",
    });
    const actual = verified.costMicros;
    const overrun = actual > request.estimatedCostMicros;
    if (overrun && !unusual) {
      await prisma.animApproval.create({
        data: {
          kind: "cost_overrun",
          targetType: "media_request",
          targetId: request.id,
          status: "pending",
          requestedByStaffId: request.createdByStaffId,
          note: "Provider cost exceeded the reservation. Further paid jobs for this episode stay blocked.",
        },
      });
    }
    if (overrun && !unusual) await captureBudgetAllowingOverrun(job.id, actual);
    else if (!unusual) await captureBudget(job.id, actual);
    await transitionJob(job.id, "succeeded", overrun ? "paid_media_finalized_overrun" : "paid_media_finalized", {
      outputAssetId: asset.id,
      actualCostMicros: actual,
      billedCostMicros: actual,
      costKind: "billed",
      finishedAt: new Date(),
      errorCode: overrun ? "cost_overrun" : null,
    });
    await revokeProviderAssetGrants(request.id);
    return prisma.animMediaRequest.update({
      where: { id: request.id },
      data: {
        status: "succeeded",
        simulation: false,
        outputAssetId: asset.id,
        actualCostMicros: actual,
        billedCostMicros: actual,
        errorCode: overrun ? "cost_overrun" : "",
      },
    });
  } catch (error) {
    await prisma.animMediaRequest.updateMany({
      where: { id: request.id, status: "finalizing" },
      data: { status: "submitted" },
    });
    throw error;
  }
}

export async function reconcilePaidMediaGeneration(
  requestId: string,
  options: { transport?: PaidMediaTransport } = {},
) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: requestId } });
  if (!request || request.status !== "ambiguous") throw new AnimationStudioError("not_ambiguous");
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  if (job.providerJobId) {
    await transitionJob(job.id, "submitted", "reconcile_found", { providerJobId: job.providerJobId }, { reconcile: true });
    return prisma.animMediaRequest.update({ where: { id: request.id }, data: { status: "submitted", errorCode: "" } });
  }

  const lookup = options.transport?.lookup;
  // A live submit without a provider request id cannot be looked up by our idempotency key.
  // Unknown charges stay held until the provider id is known or an owner records that the request is absent.
  const found = lookup
    ? await lookup(job.idempotencyKey)
    : { outcome: "unknown" as const };
  if (found.outcome === "found" && found.requestId) {
    await prisma.animJob.update({
      where: { id: job.id },
      data: { providerJobId: found.requestId, submittedAt: job.submittedAt || new Date() },
    });
    await transitionJob(job.id, "submitted", "reconcile_found", { providerJobId: found.requestId }, { reconcile: true });
    return prisma.animMediaRequest.update({ where: { id: request.id }, data: { status: "submitted", errorCode: "" } });
  }
  if (found.outcome !== "absent") {
    return prisma.animMediaRequest.update({
      where: { id: request.id },
      data: { status: "ambiguous", errorCode: "reconcile_pending" },
    });
  }
  await transitionJob(
    job.id,
    "failed",
    "reconcile_absent",
    { errorCode: "provider_absent", finishedAt: new Date() },
    { reconcile: true },
  );
  await releaseBudget(job.id);
  await revokeProviderAssetGrants(request.id);
  return prisma.animMediaRequest.update({
    where: { id: request.id },
    data: { status: "failed", errorCode: "provider_absent" },
  });
}

export async function cancelMediaGeneration(
  requestId: string,
  options: { seriesId?: string; staff?: StaffAccess } = {},
) {
  const request = await prisma.animMediaRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new AnimationStudioError("not_found");
  assertSameSeries(options.seriesId, request.seriesId);
  await requireSeriesAccess(request.seriesId, options.staff);
  if (["succeeded", "cancelled", "rejected"].includes(request.status)) {
    throw new AnimationStudioError("invalid_transition");
  }
  const job = await prisma.animJob.findUnique({ where: { id: request.jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  if (!["succeeded", "failed", "cancelled", "rejected"].includes(job.status)) {
    const { cancelJob } = await import("./jobs");
    await cancelJob(job.id);
  } else {
    await releaseBudget(job.id).catch(() => null);
  }
  const updated = await prisma.animMediaRequest.updateMany({
    where: { id: request.id, status: request.status },
    data: { status: "cancelled" },
  });
  if (updated.count !== 1) throw new AnimationStudioError("invalid_transition");
  return prisma.animMediaRequest.findUniqueOrThrow({ where: { id: request.id } });
}

export async function listMediaRequests(seriesId: string, staff?: StaffAccess) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(seriesId, staff);
  return prisma.animMediaRequest.findMany({
    where: { seriesId },
    orderBy: { createdAt: "desc" },
    take: 40,
  });
}

export async function episodeMediaSpend(episodeId: string) {
  const rows = await prisma.animMediaRequest.findMany({
    where: { episodeId, status: "succeeded" },
    select: { actualCostMicros: true, estimatedCostMicros: true, billedCostMicros: true },
  });
  return rows.reduce((sum, row) => sum + (row.billedCostMicros || row.actualCostMicros || row.estimatedCostMicros), BigInt(0));
}

export async function approveAssetForMedia(input: {
  seriesId: string;
  assetId: string;
  staffId: string;
  staff?: StaffAccess;
}) {
  await requireAnimationStudioEnabled();
  await requireSeriesAccess(input.seriesId, input.staff);
  const asset = await requirePrivateSeriesAsset(input.assetId, input.seriesId);
  const refs = await prisma.animCharacterReference.findMany({ where: { assetId: asset.id, seriesId: input.seriesId } });
  const characterKeys = new Set(refs.map((row) => row.characterKey).filter(Boolean));
  if (refs.some((row) => row.view === "board" && !row.characterKey) || characterKeys.size > 1) {
    throw new AnimationStudioError("shared_board_not_media");
  }
  if (asset.source === "mock") throw new AnimationStudioError("simulation_not_media");
  return prisma.animAsset.update({
    where: { id: asset.id },
    data: { approved: true },
  });
}
