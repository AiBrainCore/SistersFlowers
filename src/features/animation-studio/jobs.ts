import { createHash, randomUUID } from "crypto";
import { mkdtemp, readFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import { prisma } from "@/lib/db";
import { captureBudget, releaseBudget, reserveBudget } from "./budget";
import { storeUploadedAsset } from "./catalog";
import { AnimationStudioError, BudgetExceededError, IdempotencyConflictError } from "./errors";
import { composeVerticalMp4 } from "./ffmpeg";
import { markMockSucceeded } from "./providers/mock";
import { resolveProvider } from "./providers/registry";
import type { ProviderKind } from "./providers/types";
import { safeErrorMessage } from "./redact";
import { requireAnimationStudioEnabled } from "./settings";
import {
  assertReconciliationTransition,
  assertTransition,
  isJobStatus,
  type JobStatus,
} from "./state-machine";

const KINDS = new Set<ProviderKind>(["compose_episode", "generate_still", "generate_audio"]);
const LEASE_MS = 2 * 60 * 1000;

export function hashJobRequest(input: {
  episodeId: string;
  kind: string;
  provider: string;
  paid: boolean;
}) {
  return createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
}

async function transition(
  jobId: string,
  to: JobStatus,
  reason: string,
  extra: Record<string, unknown> = {},
  reconcile = false,
) {
  return prisma.$transaction(async (tx) => {
    const job = await tx.animJob.findUnique({ where: { id: jobId } });
    if (!job || !isJobStatus(job.status)) throw new AnimationStudioError("not_found");
    if (reconcile) assertReconciliationTransition(job.status, to);
    else assertTransition(job.status, to);
    const updated = await tx.animJob.update({
      where: { id: jobId },
      data: { status: to, ...extra },
    });
    await tx.animJobEvent.create({
      data: { jobId, fromStatus: job.status, toStatus: to, reason: reason.slice(0, 200) },
    });
    return updated;
  });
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
  const requestHash = hashJobRequest({
    episodeId: input.episodeId,
    kind: input.kind,
    provider: providerName,
    paid,
  });

  const existing = await prisma.animJob.findUnique({ where: { idempotencyKey: key } });
  if (existing) {
    if (existing.requestHash !== requestHash) throw new IdempotencyConflictError();
    return existing;
  }

  const episode = await prisma.animEpisode.findUnique({ where: { id: input.episodeId } });
  if (!episode) throw new AnimationStudioError("not_found");

  if (paid) {
    const provider = await resolveProvider(providerName).catch((error) => {
      if (error instanceof AnimationStudioError) return null;
      throw error;
    });
    void provider;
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
        createdByStaffId: input.staffId,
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
  await prisma.animApproval.updateMany({
    where: { targetType: "job", targetId: job.id, kind: "paid_generation", status: "pending" },
    data: {
      status: input.approve ? "approved" : "rejected",
      decidedByStaffId: input.staffId,
      decidedAt: new Date(),
    },
  });
  if (!input.approve) {
    return transition(job.id, "rejected", "owner_rejected");
  }
  // Approval is recorded. Paid submission stays blocked, so the job is not queued for a provider call.
  return transition(job.id, "queued", "owner_approved_paid_still_disabled", {
    errorCode: "paid_provider_disabled",
    errorMessage: "Paid generation stays disabled until a later approved activation",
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
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
    },
    data: { claimToken: token, leaseUntil: new Date(Date.now() + LEASE_MS), attempt: { increment: 1 } },
  });
  return claimed.count === 1 ? token : null;
}

export async function processJob(jobId: string, options?: { simulateTimeout?: boolean }) {
  const job = await prisma.animJob.findUnique({ where: { id: jobId } });
  if (!job) throw new AnimationStudioError("not_found");
  if (job.paid) {
    await prisma.animJob.update({
      where: { id: job.id },
      data: { errorCode: "paid_provider_disabled", errorMessage: "Paid generation is disabled" },
    });
    throw new AnimationStudioError("paid_provider_disabled");
  }
  if (job.status === "ambiguous") {
    throw new AnimationStudioError("reconcile_required");
  }
  if (job.status !== "queued") return job;

  const claimed = await claimJob(job.id);
  if (!claimed) return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });

  try {
    await reserveBudget({
      jobId: job.id,
      episodeId: job.episodeId,
      amountMicros: job.estimatedCostMicros,
    });
    await transition(job.id, "reserved", "budget_reserved", {
      reservedCostMicros: job.estimatedCostMicros,
    });
    await transition(job.id, "submitting", "provider_submit");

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
      await transition(job.id, "ambiguous", "submit_threw", {
        errorCode: "submit_ambiguous",
        errorMessage: safeErrorMessage(error),
      });
      return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    }

    if (submitted.outcome === "ambiguous") {
      await transition(job.id, "ambiguous", "submit_timeout", {
        providerJobId: submitted.providerJobId || null,
        submittedAt: new Date(),
        errorCode: "ambiguous_submission",
        errorMessage: "Provider submission timed out; reconciliation required",
      });
      return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    }

    await transition(job.id, "submitted", "provider_accepted", {
      providerJobId: submitted.providerJobId,
      submittedAt: new Date(),
    });
    await transition(job.id, "running", "provider_running");
    await finishMockJob(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  } catch (error) {
    if (error instanceof BudgetExceededError) {
      const current = await prisma.animJob.findUnique({ where: { id: job.id } });
      if (current?.status === "queued") {
        await transition(job.id, "failed", "budget_exceeded", {
          errorCode: "budget_exceeded",
          errorMessage: "Budget limit reached",
          finishedAt: new Date(),
        });
      }
      return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    }
    const current = await prisma.animJob.findUnique({ where: { id: job.id } });
    if (current && isJobStatus(current.status) && current.status !== "ambiguous") {
      try {
        if (current.status === "queued") {
          await transition(job.id, "failed", "worker_failed", {
            errorCode: "worker_failed",
            errorMessage: safeErrorMessage(error),
            finishedAt: new Date(),
          });
        } else if (current.status !== "failed" && current.status !== "succeeded") {
          await prisma.animJob.update({
            where: { id: job.id },
            data: {
              status: current.status === "composing" || current.status === "reserved" || current.status === "submitting" || current.status === "submitted" || current.status === "running" || current.status === "downloading"
                ? "failed"
                : current.status,
              errorCode: "worker_failed",
              errorMessage: safeErrorMessage(error),
              finishedAt: new Date(),
            },
          });
        }
      } catch {
        // Keep the original failure visible to the caller.
      }
      await releaseBudget(job.id).catch(() => null);
    }
    throw error;
  }
}

async function finishMockJob(jobId: string) {
  const job = await prisma.animJob.findUniqueOrThrow({ where: { id: jobId } });
  await transition(jobId, "downloading", "collect_result");
  const episode = await prisma.animEpisode.findUniqueOrThrow({
    where: { id: job.episodeId },
    include: { season: true },
  });

  let assetId: string | null = null;
  if (job.kind === "compose_episode") {
    await transition(jobId, "composing", "ffmpeg_compose");
    const workDir = await mkdtemp(path.join(tmpdir(), "sf-anim-"));
    const outputPath = path.join(workDir, "episode.mp4");
    const composed = await composeVerticalMp4({
      workDir,
      outputPath,
      durationSec: Math.min(45, Math.max(30, episode.durationTargetSec || 40)),
      captionsSrt: "1\n00:00:00,000 --> 00:00:02,500\nSisters Flowers\n",
    });
    const bytes = await readFile(composed.outputPath);
    const asset = await storeUploadedAsset({
      seriesId: episode.season.seriesId,
      episodeId: episode.id,
      kind: "render",
      mimeType: "video/mp4",
      bytes,
      source: "compose",
    });
    assetId = asset.id;
  } else {
    const bytes = Buffer.from(`mock:${job.kind}:${job.episodeId}`);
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

  await markMockSucceeded(job.idempotencyKey);
  const actual = job.estimatedCostMicros;
  await captureBudget(job.id, actual);
  await transition(jobId, "succeeded", "mock_complete", {
    outputAssetId: assetId,
    actualCostMicros: actual,
    finishedAt: new Date(),
    errorCode: null,
    errorMessage: null,
  });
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

  const provider = await resolveProvider(job.provider);
  const lookup = await provider.lookup(job.idempotencyKey);
  if (lookup.found === "unknown") return job;
  if (lookup.found === false) {
    await transition(job.id, "failed", "reconcile_absent", {
      errorCode: "provider_absent",
      errorMessage: "Provider has no record of this submission",
      finishedAt: new Date(),
    }, true);
    await releaseBudget(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }

  await transition(job.id, "submitted", "reconcile_found", {
    providerJobId: lookup.providerJobId,
    errorCode: null,
    errorMessage: null,
  }, true);
  if (lookup.status === "failed") {
    await transition(job.id, "running", "reconcile_running", {}, false).catch(() => null);
    const current = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    if (current.status === "submitted") {
      await transition(job.id, "failed", "reconcile_provider_failed", {
        errorCode: "provider_failed",
        finishedAt: new Date(),
      });
    }
    await releaseBudget(job.id);
    return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
  }
  await transition(job.id, "running", "reconcile_continue");
  await finishMockJob(job.id);
  return prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
}

export async function processQueuedJobs(limit = 3) {
  await requireAnimationStudioEnabled();
  const bounded = Math.min(5, Math.max(1, limit));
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
  const updated = await transition(jobId, "cancelled", "cancelled_by_staff", { finishedAt: new Date() });
  await releaseBudget(jobId).catch(() => null);
  return updated;
}
