import { createHash, randomUUID } from "crypto";
import { prisma } from "@/lib/db";
import {
  submitIndexNowUrls,
  type IndexNowSubmitResult,
} from "@/lib/indexnow/client";
import { indexNowEnabled } from "@/lib/indexnow/config";
import { normalizeIndexNowUrls } from "@/lib/indexnow/urls";

const LEASE_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

function contentHash(urls: string[]) {
  return createHash("sha256").update([...urls].sort().join("\n")).digest("hex");
}

function isUniqueConflict(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

/**
 * Persist a new submission. Identical unsent work is coalesced.
 * Completed rows stay in history, and a later change inserts a new row.
 * Does not send. Cron or an explicit owner drain claims and submits.
 */
export async function scheduleIndexNow(urls: string[], reason: string) {
  try {
    const normalized = normalizeIndexNowUrls(urls);
    if (!normalized.length) return;
    const key = contentHash(normalized);
    try {
      await prisma.indexNowSubmission.create({
        data: {
          dedupeKey: key,
          reason,
          urlsJson: JSON.stringify(normalized),
          status: indexNowEnabled() ? "pending" : "held",
        },
      });
    } catch (error) {
      if (!isUniqueConflict(error)) throw error;
    }
    if (indexNowEnabled()) {
      try {
        const { after } = await import("next/server");
        after(() => {
          void processIndexNowQueue(5).catch((error) => {
            console.error("[indexnow] process failed", error);
          });
        });
      } catch {
        // Cron or the owner drain still claims the row when there is no request.
      }
    }
  } catch (error) {
    console.error("[indexnow] enqueue failed", error);
  }
}

async function claimNext(now: Date) {
  const candidates = await prisma.indexNowSubmission.findMany({
    where: {
      OR: [
        {
          status: { in: ["pending", "retry"] },
          OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }],
        },
        { status: "processing", leaseUntil: { lt: now } },
      ],
    },
    orderBy: { createdAt: "asc" },
    take: 20,
  });

  for (const candidate of candidates) {
    const token = randomUUID();
    const leaseUntil = new Date(Date.now() + LEASE_MS);
    const claimed =
      candidate.status === "processing"
        ? await prisma.indexNowSubmission.updateMany({
            where: {
              id: candidate.id,
              status: "processing",
              leaseUntil: { lt: now },
            },
            data: {
              status: "processing",
              claimToken: token,
              claimedAt: now,
              leaseUntil,
            },
          })
        : await prisma.indexNowSubmission.updateMany({
            where: {
              id: candidate.id,
              status: { in: ["pending", "retry"] },
            },
            data: {
              status: "processing",
              claimToken: token,
              claimedAt: now,
              leaseUntil,
            },
          });
    if (claimed.count === 1) {
      return { row: candidate, token };
    }
  }
  return null;
}

function summarize(result: IndexNowSubmitResult, previousAttempts: number) {
  const attempts = previousAttempts + 1;
  const exhausted = attempts >= MAX_ATTEMPTS;
  const batches = result.batches;
  const failedRetry = batches.filter((batch) => !batch.ok && batch.retryable);
  const failedPermanent = batches.filter((batch) => !batch.ok && !batch.retryable);
  const succeeded = batches.filter((batch) => batch.ok);
  const last = batches.at(-1);

  if (result.skipped) {
    return {
      attempts: previousAttempts,
      status: "held",
      urls: null as string[] | null,
      lastStatus: null as number | null,
      lastError: result.skipped,
      nextAttemptAt: null as Date | null,
      sentAt: null as Date | null,
      batchResultsJson: JSON.stringify(batches),
    };
  }

  if (batches.length > 0 && succeeded.length === batches.length) {
    return {
      attempts,
      status: "success",
      urls: null,
      lastStatus: last?.status ?? null,
      lastError: null,
      nextAttemptAt: null,
      sentAt: new Date(),
      batchResultsJson: JSON.stringify(batches),
    };
  }

  if (failedRetry.length && !exhausted) {
    return {
      attempts,
      status: "retry",
      urls: failedRetry.flatMap((batch) => batch.urls),
      lastStatus: failedRetry[0]?.status ?? null,
      lastError: failedRetry[0]?.error || "retry",
      nextAttemptAt: new Date(
        Date.now() + Math.min(30 * 60_000, 1000 * 2 ** attempts),
      ),
      sentAt: null,
      batchResultsJson: JSON.stringify(batches),
    };
  }

  const mixed = succeeded.length > 0 && (failedRetry.length > 0 || failedPermanent.length > 0);
  return {
    attempts,
    status: mixed ? "partial" : "failed",
    urls: [...failedRetry, ...failedPermanent].flatMap((batch) => batch.urls),
    lastStatus: last?.status ?? null,
    lastError: failedPermanent[0]?.error || failedRetry[0]?.error || "failed",
    nextAttemptAt: null,
    sentAt: null,
    batchResultsJson: JSON.stringify(batches),
  };
}

export async function processIndexNowQueue(
  limit = 10,
  deps?: {
    submit?: (urls: string[]) => Promise<IndexNowSubmitResult>;
  },
) {
  if (!indexNowEnabled()) return { processed: 0 };

  await prisma.indexNowSubmission.updateMany({
    where: { status: "held" },
    data: { status: "pending", nextAttemptAt: null },
  });

  const submit = deps?.submit || ((urls: string[]) => submitIndexNowUrls(urls));
  let processed = 0;

  for (let i = 0; i < limit; i += 1) {
    const claimed = await claimNext(new Date());
    if (!claimed) break;
    const { row, token } = claimed;
    let urls: string[] = [];
    try {
      urls = JSON.parse(row.urlsJson) as string[];
    } catch {
      urls = [];
    }

    try {
      const result = await submit(urls);
      const summary = summarize(result, row.attempts);
      await prisma.indexNowSubmission.updateMany({
        where: { id: row.id, claimToken: token },
        data: {
          attempts: summary.attempts,
          status: summary.status,
          lastStatus: summary.lastStatus,
          lastError: summary.lastError,
          nextAttemptAt: summary.nextAttemptAt,
          sentAt: summary.sentAt ?? row.sentAt,
          batchResultsJson: summary.batchResultsJson,
          ...(summary.urls ? { urlsJson: JSON.stringify(summary.urls) } : {}),
          claimToken: null,
          claimedAt: null,
          leaseUntil: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "process_failed";
      await prisma.indexNowSubmission.updateMany({
        where: { id: row.id, claimToken: token },
        data: {
          status: "retry",
          lastError: message,
          nextAttemptAt: new Date(Date.now() + 30_000),
          claimToken: null,
          claimedAt: null,
          leaseUntil: null,
        },
      });
    }
    processed += 1;
  }

  return { processed };
}

export async function retryFailedIndexNow(id: string) {
  await prisma.indexNowSubmission.updateMany({
    where: { id, status: { in: ["failed", "partial", "retry"] } },
    data: {
      status: indexNowEnabled() ? "pending" : "held",
      nextAttemptAt: null,
      lastError: null,
      claimToken: null,
      leaseUntil: null,
    },
  });
}
