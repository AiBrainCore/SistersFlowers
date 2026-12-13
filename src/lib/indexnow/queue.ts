import { createHash } from "crypto";
import { prisma } from "@/lib/db";
import { submitIndexNowUrls } from "@/lib/indexnow/client";
import { indexNowEnabled } from "@/lib/indexnow/config";
import { normalizeIndexNowUrls } from "@/lib/indexnow/urls";

function dedupeKey(urls: string[]) {
  return createHash("sha256").update(urls.join("\n")).digest("hex");
}

/** Persist URLs, then process without blocking the caller on network failure. */
export async function scheduleIndexNow(urls: string[], reason: string) {
  try {
    const normalized = normalizeIndexNowUrls(urls);
    if (!normalized.length) return;
    const key = dedupeKey(normalized);
    const recent = await prisma.indexNowSubmission.findUnique({
      where: { dedupeKey: key },
    });
    if (
      recent &&
      (recent.status === "pending" ||
        recent.status === "success" ||
        recent.status === "held") &&
      Date.now() - recent.updatedAt.getTime() < 10 * 60 * 1000
    ) {
      return;
    }
    await prisma.indexNowSubmission.upsert({
      where: { dedupeKey: key },
      create: {
        dedupeKey: key,
        reason,
        urlsJson: JSON.stringify(normalized),
        status: indexNowEnabled() ? "pending" : "held",
      },
      update: {
        reason,
        urlsJson: JSON.stringify(normalized),
        status: indexNowEnabled() ? "pending" : "held",
        attempts: 0,
        lastError: null,
        lastStatus: null,
      },
    });
    void processIndexNowQueue(5).catch((error) => {
      console.error("[indexnow] process failed", error);
    });
  } catch (error) {
    console.error("[indexnow] enqueue failed", error);
  }
}

export async function processIndexNowQueue(limit = 10) {
  if (!indexNowEnabled()) return { processed: 0 };
  const rows = await prisma.indexNowSubmission.findMany({
    where: {
      status: { in: ["pending", "retry"] },
      OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }],
    },
    orderBy: { createdAt: "asc" },
    take: limit,
  });

  let processed = 0;
  for (const row of rows) {
    let urls: string[] = [];
    try {
      urls = JSON.parse(row.urlsJson) as string[];
    } catch {
      urls = [];
    }
    const result = await submitIndexNowUrls(urls);
    const last = result.attempts.at(-1);
    const ok = result.attempts.length > 0 && result.attempts.every((item) => item.ok);
    const retryable = result.attempts.some((item) => item.retryable) && !ok;
    const attempts = row.attempts + 1;
    const exhausted = attempts >= 5;
    await prisma.indexNowSubmission.update({
      where: { id: row.id },
      data: {
        attempts,
        lastStatus: last?.status ?? null,
        lastError: result.skipped || last?.error || null,
        status: ok
          ? "success"
          : result.skipped
            ? "held"
            : retryable && !exhausted
              ? "retry"
              : "failed",
        nextAttemptAt:
          retryable && !exhausted
            ? new Date(Date.now() + Math.min(30 * 60_000, 1000 * 2 ** attempts))
            : null,
        sentAt: ok ? new Date() : row.sentAt,
      },
    });
    processed += 1;
  }
  return { processed };
}

export async function retryFailedIndexNow(id: string) {
  await prisma.indexNowSubmission.update({
    where: { id },
    data: { status: "pending", nextAttemptAt: null, lastError: null },
  });
  await processIndexNowQueue(5);
}
