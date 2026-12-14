import { createHash, randomUUID } from "crypto";
import { mkdtemp, readFile, rm } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { captureBudget, releaseBudget, reserveBudget } from "./budget";
import { storeUploadedAsset } from "./catalog";
import {
  AnimationStudioError,
  BudgetExceededError,
  IdempotencyConflictError,
  LeaseLostError,
} from "./errors";
import { composeVerticalMp4 } from "./ffmpeg";
import { composeApprovedTimeline } from "./timeline-compose";
import { inspectTimelineReadiness } from "./timeline-readiness";
import {
  assertManifestCurrent,
  buildComposeManifest,
  hashManifest,
  parseManifest,
} from "./timeline-manifest";
import { markMockSucceeded } from "./providers/mock";
import { resolveProvider } from "./providers/registry";
import type { ProviderKind } from "./providers/types";
import { safeErrorMessage } from "./redact";
import { requireAnimationStudioEnabled } from "./settings";
import {
  assertReconciliationTransition,
  assertTransition,
  isJobStatus,
  isTerminal,
  type JobStatus,
} from "./state-machine";

const KINDS = new Set<ProviderKind>(["compose_episode", "compose_timeline", "generate_still", "generate_audio"]);
const LEASE_MS = 2 * 60 * 1000;
const RECOVERABLE = ["queued", "reserved", "submitting", "submitted", "running", "downloading", "composing"];

type JobPatch = {
  reservedCostMicros?: bigint;
  providerJobId?: string | null;
  submittedAt?: Date;
  errorCode?: string | null;
  errorMessage?: string | null;
  finishedAt?: Date | null;
  outputAssetId?: string | null;
  actualCostMicros?: bigint;
  billedCostMicros?: bigint;
  costKind?: string;
  claimToken?: string | null;
  leaseUntil?: Date | null;
  heartbeatAt?: Date | null;
  consentScope?: string;
};

export function hashJobRequest(input: {
  episodeId: string;
  kind: string;
  provider: string;
  paid: boolean;
  manifestHash?: string;
}) {
  return createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
}

async function pinTimelineManifest(episodeId: string) {
  const manifest = await buildComposeManifest(episodeId);
  if (!manifest) {
    const readiness = await inspectTimelineReadiness(episodeId);
    const missing = "missing" in readiness ? readiness.missing.join(",").slice(0, 240) : "approved_timeline";
    throw new AnimationStudioError("missing_approved_media", missing);
  }
  return { json: JSON.stringify(manifest), hash: hashManifest(manifest) };
}

export function paidConsentScope(input: { provider: string; kind: string; episodeId: string }) {
  return `paid_generation:${input.provider}:${input.kind}:${input.episodeId}`.slice(0, 200);
}

/**
 * Compare-and-swap a job status.
 * Worker transitions must present the lease fencing token.
 * Staff transitions omit the token and rotate it on cancellation.
 */
export async function transitionJob(
  jobId: string,
  to: JobStatus,
  reason: string,
  extra: JobPatch = {},
  options: { reconcile?: boolean; claimToken?: string } = {},
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "AnimJob" WHERE "id" = ${jobId} FOR UPDATE`;
    const job = await tx.animJob.findUnique({ where: { id: jobId } });
    if (!job || !isJobStatus(job.status)) throw new AnimationStudioError("not_found");
    if (options.claimToken && job.claimToken !== options.claimToken) {
      throw new LeaseLostError();
    }
    if (job.status === "cancelled" && to !== "cancelled") throw new LeaseLostError();
    if (options.reconcile) assertReconciliationTransition(job.status, to);
    else assertTransition(job.status, to);

    const data: Prisma.AnimJobUpdateManyMutationInput = {
      status: to,
      ...extra,
    };
    if (options.claimToken) {
      data.heartbeatAt = new Date();
      data.leaseUntil = new Date(Date.now() + LEASE_MS);
    }

    const updated = await tx.animJob.updateMany({
      where: {
        id: jobId,
        status: job.status,
        ...(options.claimToken ? { claimToken: options.claimToken } : {}),
      },
      data,
    });
    if (updated.count !== 1) throw new LeaseLostError();
    await tx.animJobEvent.create({
      data: { jobId, fromStatus: job.status, toStatus: to, reason: reason.slice(0, 200) },
    });
    return tx.animJob.findUniqueOrThrow({ where: { id: jobId } });
  });
}

export async function heartbeatJob(jobId: string, claimToken: string) {
  const updated = await prisma.animJob.updateMany({
    where: {
      id: jobId,
      claimToken,
      status: { notIn: ["succeeded", "failed", "cancelled", "rejected"] },
    },
    data: {
      heartbeatAt: new Date(),
      leaseUntil: new Date(Date.now() + LEASE_MS),
    },
  });
  return updated.count === 1;
}

async function assertLease(jobId: string, claimToken: string) {
  const job = await prisma.animJob.findUnique({ where: { id: jobId } });
  if (!job || job.claimToken !== claimToken || job.status === "cancelled" || isTerminal(job.status as JobStatus)) {
    throw new LeaseLostError();
  }
  return job;
}

export async function createJob(input: {
  episodeId: string;
  kind: string;
  idempotencyKey: string;
  provider?: string;
  paid?: boolean;
  staffId: string;
}) {
  await requireAnimationStudioEnabled();
  const key = input.idempotencyKey.trim();
  if (key.length < 8 || key.length > 120) throw new AnimationStudioError("invalid_idempotency_key");
  if (!KINDS.has(input.kind as ProviderKind)) throw new AnimationStudioError("invalid_job_kind");
  const paid = Boolean(input.paid);
  const providerName = paid ? input.provider || "openai_video" : "mock";
  if (input.kind === "compose_timeline") {
    const episode = await prisma.animEpisode.findUnique({ where: { id: input.episodeId } });
    if (!episode) throw new AnimationStudioError("not_found");
  }
  const pinned =
    input.kind === "compose_timeline" ? await pinTimelineManifest(input.episodeId) : { json: "", hash: "" };
  if (input.kind === "compose_timeline" && !pinned.hash) {
    throw new AnimationStudioError("compose_manifest_required");
  }
  const requestHash = hashJobRequest({
    episodeId: input.episodeId,
    kind: input.kind,
    provider: providerName,
    paid,
    ...(input.kind === "compose_timeline" ? { manifestHash: pinned.hash || "unpinned" } : {}),
  });

  const existing = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
  if (existing) {
    if (existing.requestHash !== requestHash) throw new IdempotencyConflictError();
    return existing;
  }

  const episode = await prisma.animEpisode.findUnique({ where: { id: input.episodeId } });
  if (!episode) throw new AnimationStudioError("not_found");

  if (paid) {
    const consentScope = paidConsentScope({
      provider: providerName,
      kind: input.kind,
      episodeId: input.episodeId,
    });
    const created = await prisma.animJob.create({
      data: {
        episodeId: input.episodeId,
        kind: input.kind,
        status: "awaiting_approval",
        idempotencyKey: key,
        requestHash,
        provider: providerName,
        paid: true,
        estimatedCostMicros: BigInt(0),
        consentScope,
        createdByStaffId: input.staffId,
        composeManifest: pinned.json,
        composeManifestHash: pinned.hash,
        billedCostMicros: BigInt(0),
        costKind: "internal",
      },
    });
    await prisma.animJobEvent.create({
      data: {
        jobId: created.id,
        fromStatus: "draft",
        toStatus: "awaiting_approval",
        reason: "paid_generation_requires_approval",
      },
    });
    await prisma.animApproval.create({
      data: {
        kind: "paid_generation",
        targetType: "job",
        targetId: created.id,
        status: "pending",
        requestedByStaffId: input.staffId,
        note: consentScope,
      },
    });
    return created;
  }

  const provider = await resolveProvider("mock");
  try {
    const created = await prisma.animJob.create({
      data: {
        episodeId: input.episodeId,
        kind: input.kind,
        status: "queued",
        idempotencyKey: key,
        requestHash,
        provider: provider.id,
        paid: false,
        estimatedCostMicros: provider.estimateMicros(input.kind as ProviderKind),
        createdByStaffId: input.staffId,
        composeManifest: pinned.json,
        composeManifestHash: pinned.hash,
        billedCostMicros: BigInt(0),
        costKind: "internal",
      },
    });
    await prisma.animJobEvent.create({
      data: { jobId: created.id, fromStatus: "draft", toStatus: "queued", reason: "mock_queued" },
    });
    return created;
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && (error as { code?: string }).code === "P2002") {
      const raced = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
      if (raced && raced.requestHash === requestHash) return raced;
      throw new IdempotencyConflictError();
    }
    throw error;
  }
}

export async function decidePaidGeneration(input: {
  jobId: string;
  staffId: string;
  approve: boolean;
}) {
  await requireAnimationStudioEnabled();
  const job = await prisma.animJob.findUnique({ where: { id: input.jobId } });
  if (!job || job.status !== "awaiting_approval") throw new AnimationStudioError("not_awaiting_approval");
  const consentScope =
    job.consentScope ||
    paidConsentScope({ provider: job.provider, kind: job.kind, episodeId: job.episodeId });
  await prisma.animApproval.updateMany({
    where: { targetType: "job", targetId: job.id, kind: "paid_generation", status: "pending" },
    data: {
      status: input.approve ? "approved" : "rejected",
      decidedByStaffId: input.staffId,
      decidedAt: new Date(),
      note: consentScope,
    },
  });
  if (!input.approve) {
    return transitionJob(job.id, "rejected", "owner_rejected", { finishedAt: new Date() });
  }
  // Approval is recorded with the original consent scope. The job stays non-executable
  // until a later activation supplies a provider estimate and a budget reservation.
  return transitionJob(job.id, "approved_pending_activation", "owner_approved_paid_still_disabled", {
    errorCode: "paid_provider_disabled",
    errorMessage: "Paid generation stays disabled until a later approved activation",
    consentScope,
    claimToken: null,
    leaseUntil: null,
  });
}

export async function listJobs(take = 50) {
  await requireAnimationStudioEnabled();
  return prisma.animJob.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: { episode: true, reservation: true },
  });
}

export async function getJob(id: string) {
  await requireAnimationStudioEnabled();
  return prisma.animJob.findUnique({
    where: { id },
    include: { events: { orderBy: { createdAt: "asc" } }, reservation: true, episode: true },
  });
}

async function claimJob(jobId: string) {
  const token = randomUUID();
  const now = new Date();
  const claimed = await prisma.animJob.updateMany({
    where: {
      id: jobId,
      status: "queued",
      paid: false,
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: {
      claimToken: token,
      leaseUntil: new Date(Date.now() + LEASE_MS),
      heartbeatAt: now,
      attempt: { increment: 1 },
    },
  });
  return claimed.count === 1 ? token : null;
}

async function claimExpiredJob(jobId: string) {
  const token = randomUUID();
  const now = new Date();
  const claimed = await prisma.animJob.updateMany({
    where: {
      id: jobId,
      paid: false,
      status: { in: RECOVERABLE },
      leaseUntil: { lt: now },
    },
    data: {
      claimToken: token,
      leaseUntil: new Date(Date.now() + LEASE_MS),
      heartbeatAt: now,
    },
  });
  return claimed.count === 1 ? token : null;
}

export async function processJob(jobId: string, options?: { simulateTimeout?: boolean }) {
  const job = await prisma.animJob.findUnique({ where: { id: jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  if (job.paid) {
    await prisma.animJob.updateMany({
      where: { id: job.id, paid: true },
      data: { errorCode: "paid_provider_disabled", errorMessage: "Paid generation is disabled" },
    });
    throw new AnimationStudioError("paid_provider_disabled");
  }
  if (job.status === "ambiguous") {
    throw new AnimationStudioError("reconcile_required");
  }
  if (job.status === "approved_pending_activation") {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  if (job.status !== "queued") return job;

  const claimed = await claimJob(job.id);
  if (!claimed) return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  return runClaimedJob(job.id, claimed, options);
}

async function runClaimedJob(
  jobId: string,
  claimToken: string,
  options?: { simulateTimeout?: boolean; resume?: boolean },
) {
  const job = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  try {
    await assertLease(jobId, claimToken);
    if (job.status === "queued") {
      await reserveBudget({
        jobId: job.id,
        episodeId: job.episodeId,
        amountMicros: job.estimatedCostMicros,
      });
      await transitionJob(
        job.id,
        "reserved",
        "budget_reserved",
        { reservedCostMicros: job.estimatedCostMicros },
        { claimToken },
      );
    }

    const current = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
    if (current.status === "reserved") {
      await submitClaimedJob(jobId, claimToken, options);
    }

    const afterSubmit = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
    if (afterSubmit.status === "ambiguous" || isTerminal(afterSubmit.status as JobStatus)) {
      return afterSubmit;
    }
    if (
      afterSubmit.status === "submitted" ||
      afterSubmit.status === "running" ||
      afterSubmit.status === "downloading" ||
      afterSubmit.status === "composing"
    ) {
      await finishMockJob(jobId, claimToken);
    }
    return prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  } catch (error) {
    if (error instanceof LeaseLostError) throw error;
    if (error instanceof BudgetExceededError) {
      const current = await prisma.animJob.findUnique({ where: { id: job.id } });
      if (current?.status === "queued" && current.claimToken === claimToken) {
        await transitionJob(
          job.id,
          "failed",
          "budget_exceeded",
          {
            errorCode: "budget_exceeded",
            errorMessage: "Budget limit reached",
            finishedAt: new Date(),
            leaseUntil: null,
          },
          { claimToken },
        );
      }
      return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    }
    const current = await prisma.animJob.findUnique({ where: { id: job.id } });
    if (current && current.claimToken === claimToken && isJobStatus(current.status) && current.status !== "ambiguous") {
      try {
        if (!isTerminal(current.status) && current.status !== "cancelled") {
          await transitionJob(
            job.id,
            "failed",
            "worker_failed",
            {
              errorCode: error instanceof AnimationStudioError ? error.code : "worker_failed",
              errorMessage: safeErrorMessage(error),
              finishedAt: new Date(),
              leaseUntil: null,
            },
            { claimToken },
          );
        }
      } catch {
        // A concurrent cancel or lease loss keeps the newer state.
      }
      await releaseBudget(job.id, prisma, { claimToken }).catch(() => null);
    }
    throw error;
  }
}

async function submitClaimedJob(
  jobId: string,
  claimToken: string,
  options?: { simulateTimeout?: boolean },
) {
  const job = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  await transitionJob(job.id, "submitting", "provider_submit", {}, { claimToken });
  const provider = await resolveProvider(job.provider);
  let submitted;
  try {
    submitted = await provider.submit({
      idempotencyKey: job.idempotencyKey,
      kind: job.kind as ProviderKind,
      episodeId: job.episodeId,
      simulateTimeout: options?.simulateTimeout,
    });
  } catch (error) {
    await transitionJob(
      job.id,
      "ambiguous",
      "submit_threw",
      {
        errorCode: "submit_ambiguous",
        errorMessage: safeErrorMessage(error),
        leaseUntil: null,
      },
      { claimToken },
    );
    return;
  }

  if (submitted.outcome === "ambiguous") {
    await transitionJob(
      job.id,
      "ambiguous",
      "submit_timeout",
      {
        providerJobId: submitted.providerJobId || null,
        submittedAt: new Date(),
        errorCode: "ambiguous_submission",
        errorMessage: "Provider submission timed out; reconciliation required",
        leaseUntil: null,
      },
      { claimToken },
    );
    return;
  }

  await transitionJob(
    job.id,
    "submitted",
    "provider_accepted",
    { providerJobId: submitted.providerJobId, submittedAt: new Date() },
    { claimToken },
  );
  await transitionJob(job.id, "running", "provider_running", {}, { claimToken });
}

async function finishMockJob(jobId: string, claimToken: string) {
  let job = await assertLease(jobId, claimToken);
  const episode = await prisma.animEpisode.findUniqueOrThrow({
    where: { id: job.episodeId },
    include: { season: true },
  });

  if (job.status === "submitted") {
    await transitionJob(jobId, "running", "reconcile_running", {}, { claimToken });
    job = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  }
  if (job.status === "running") {
    await transitionJob(jobId, "downloading", "collect_result", {}, { claimToken });
    job = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  }

  let assetId: string | null = job.outputAssetId;
  if (!assetId && job.kind === "compose_timeline") {
    if (job.status === "downloading") {
      await transitionJob(jobId, "composing", "timeline_compose", {}, { claimToken });
    }
    await heartbeatJob(jobId, claimToken);
    const workDir = await mkdtemp(path.join(tmpdir(), "sf-anim-"));
    try {
      const outputPath = path.join(workDir, "episode.mp4");
      const manifest = parseManifest(job.composeManifest);
      if (!manifest || !job.composeManifestHash || hashManifest(manifest) !== job.composeManifestHash) {
        throw new AnimationStudioError("compose_manifest_required");
      }
      await assertManifestCurrent(episode.id, manifest);
      const stableKey = `private/${episode.season.seriesId}/job-${job.id}`;
      const existingOutput = await prisma.animAsset.findUnique({ where: { storageKey: stableKey } });
      if (existingOutput) {
        assetId = existingOutput.id;
      } else {
        const composed = await composeApprovedTimeline({
          episodeId: episode.id,
          workDir,
          outputPath,
          manifest,
          heartbeat: () => heartbeatJob(jobId, claimToken),
        });
        const bytes = await readFile(composed.outputPath);
        await assertLease(jobId, claimToken);
        await assertManifestCurrent(episode.id, manifest);
        const asset = await storeUploadedAsset({
          seriesId: episode.season.seriesId,
          episodeId: episode.id,
          kind: "render",
          mimeType: "video/mp4",
          bytes,
          source: "compose",
          storageKey: stableKey,
        });
        assetId = asset.id;
      }
      await prisma.animJob.updateMany({
        where: { id: jobId, claimToken },
        data: { outputAssetId: assetId },
      });
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  } else if (!assetId && job.kind === "compose_episode") {
    if (job.status === "downloading") {
      await transitionJob(jobId, "composing", "ffmpeg_compose", {}, { claimToken });
    }
    await heartbeatJob(jobId, claimToken);
    const workDir = await mkdtemp(path.join(tmpdir(), "sf-anim-"));
    try {
      const outputPath = path.join(workDir, "episode.mp4");
      const composed = await composeVerticalMp4({
        workDir,
        outputPath,
        durationSec: Math.min(45, Math.max(30, episode.durationTargetSec || 40)),
        captionsSrt: "1\n00:00:00,000 --> 00:00:02,500\nSisters Flowers\n",
      });
      const bytes = await readFile(composed.outputPath);
      await assertLease(jobId, claimToken);
      const asset = await storeUploadedAsset({
        seriesId: episode.season.seriesId,
        episodeId: episode.id,
        kind: "render",
        mimeType: "video/mp4",
        bytes,
        source: "compose",
      });
      assetId = asset.id;
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  } else if (!assetId) {
    const bytes = Buffer.from(`mock:${job.kind}:${job.episodeId}`);
    await assertLease(jobId, claimToken);
    const asset = await storeUploadedAsset({
      seriesId: episode.season.seriesId,
      episodeId: episode.id,
      kind: job.kind === "generate_audio" ? "audio" : "frame",
      mimeType: "text/plain",
      bytes,
      source: "mock",
    });
    assetId = asset.id;
  }

  await assertLease(jobId, claimToken);
  await markMockSucceeded(job.idempotencyKey);
  const actual = job.estimatedCostMicros;
  await captureBudget(job.id, actual, prisma, { claimToken });
  if (job.kind === "compose_timeline") {
    const pinned = parseManifest(
      (await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } })).composeManifest,
    );
    if (!pinned || hashManifest(pinned) !== job.composeManifestHash) {
      throw new AnimationStudioError("compose_manifest_required");
    }
    await assertManifestCurrent(job.episodeId, pinned);
    const kept = await prisma.animJob.updateMany({
      where: { id: jobId, claimToken, composeManifestHash: job.composeManifestHash },
      data: { heartbeatAt: new Date() },
    });
    if (kept.count !== 1) throw new AnimationStudioError("timeline_snapshot_changed");
  }
  await transitionJob(
    jobId,
    "succeeded",
    job.kind === "compose_timeline" ? "timeline_complete_internal_cost" : "mock_complete",
    {
      outputAssetId: assetId,
      actualCostMicros: actual,
      billedCostMicros: BigInt(0),
      costKind: "internal",
      finishedAt: new Date(),
      errorCode: null,
      errorMessage: null,
      leaseUntil: null,
    },
    { claimToken },
  );
}

/**
 * Reconcile an ambiguous submission by looking up the provider record.
 * Never submits again.
 */
export async function reconcileJob(jobId: string) {
  await requireAnimationStudioEnabled();
  const job = await prisma.animJob.findUnique({ where: { id: jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  if (job.status !== "ambiguous") throw new AnimationStudioError("not_ambiguous");
  if (job.paid) throw new AnimationStudioError("paid_provider_disabled");

  const token = randomUUID();
  const claimed = await prisma.animJob.updateMany({
    where: { id: job.id, status: "ambiguous" },
    data: {
      claimToken: token,
      leaseUntil: new Date(Date.now() + LEASE_MS),
      heartbeatAt: new Date(),
    },
  });
  if (claimed.count !== 1) throw new AnimationStudioError("not_ambiguous");

  const provider = await resolveProvider(job.provider);
  const lookup = await provider.lookup(job.idempotencyKey);
  if (lookup.found === "unknown") {
    await prisma.animJob.updateMany({
      where: { id: job.id, claimToken: token, status: "ambiguous" },
      data: { leaseUntil: null },
    });
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }
  if (lookup.found === false) {
    await transitionJob(
      job.id,
      "failed",
      "reconcile_absent",
      {
        errorCode: "provider_absent",
        errorMessage: "Provider has no record of this submission",
        finishedAt: new Date(),
        leaseUntil: null,
      },
      { reconcile: true, claimToken: token },
    );
    await releaseBudget(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }

  await transitionJob(
    job.id,
    "submitted",
    "reconcile_found",
    {
      providerJobId: lookup.providerJobId,
      errorCode: null,
      errorMessage: null,
    },
    { reconcile: true, claimToken: token },
  );
  if (lookup.status === "failed") {
    await transitionJob(
      job.id,
      "failed",
      "reconcile_provider_failed",
      { errorCode: "provider_failed", finishedAt: new Date(), leaseUntil: null },
      { claimToken: token },
    );
    await releaseBudget(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }
  await finishMockJob(job.id, token);
  return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
}

/**
 * Recover jobs whose worker lease expired.
 * Submitting jobs become ambiguous and are never submitted again.
 * Later in-flight states resume from provider lookup, without a new submit.
 */
export async function recoverJob(jobId: string) {
  const token = await claimExpiredJob(jobId);
  if (!token) return prisma.animJob.findUnique({ where: { id: jobId } });
  const job = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  if (job.claimToken !== token) return job;

  if (job.status === "queued" || job.status === "reserved") {
    return runClaimedJob(job.id, token, { resume: true });
  }
  if (job.status === "submitting") {
    await transitionJob(
      job.id,
      "ambiguous",
      "lease_expired_during_submit",
      {
        errorCode: "ambiguous_submission",
        errorMessage: "Worker stopped during submission; reconciliation required",
        leaseUntil: null,
      },
      { claimToken: token },
    );
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }

  const provider = await resolveProvider(job.provider);
  const lookup = await provider.lookup(job.idempotencyKey);
  if (lookup.found === "unknown") {
    await prisma.animJob.updateMany({
      where: { id: job.id, claimToken: token },
      data: {
        errorCode: "lookup_unknown",
        errorMessage: "Provider lookup is unknown; submission was not retried",
        leaseUntil: null,
      },
    });
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }
  if (lookup.found === false) {
    await transitionJob(
      job.id,
      "failed",
      "recover_absent",
      {
        errorCode: "provider_absent",
        errorMessage: "Provider has no record of this submission",
        finishedAt: new Date(),
        leaseUntil: null,
      },
      { claimToken: token },
    );
    await releaseBudget(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }
  if (lookup.status === "failed") {
    await transitionJob(
      job.id,
      "failed",
      "recover_provider_failed",
      { errorCode: "provider_failed", finishedAt: new Date(), leaseUntil: null },
      { claimToken: token },
    );
    await releaseBudget(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }
  await finishMockJob(job.id, token);
  return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
}

export async function reapStaleJobs(limit = 5) {
  const bounded = Math.min(5, Math.max(1, limit));
  const stale = await prisma.animJob.findMany({
    where: {
      paid: false,
      status: { in: RECOVERABLE },
      leaseUntil: { lt: new Date() },
    },
    orderBy: { leaseUntil: "asc" },
    take: bounded,
  });
  const results = [];
  for (const job of stale) {
    results.push(await recoverJob(job.id));
  }
  return results;
}

export async function processQueuedJobs(limit = 3) {
  await requireAnimationStudioEnabled();
  const bounded = Math.min(5, Math.max(1, limit));
  await reapStaleJobs(bounded);
  const jobs = await prisma.animJob.findMany({
    where: { status: "queued", paid: false },
    orderBy: { createdAt: "asc" },
    take: bounded,
  });
  const results = [];
  for (const job of jobs) {
    results.push(await processJob(job.id));
  }
  return results;
}

export async function cancelJob(jobId: string) {
  const job = await prisma.animJob.findUnique({ where: { id: jobId } });
  if (!job || !isJobStatus(job.status)) throw new AnimationStudioError("not_found");
  const updated = await transitionJob(jobId, "cancelled", "cancelled_by_staff", {
    finishedAt: new Date(),
    claimToken: `cancelled:${randomUUID()}`,
    leaseUntil: null,
    heartbeatAt: new Date(),
  });
  await releaseBudget(jobId).catch(() => null);
  return updated;
}
