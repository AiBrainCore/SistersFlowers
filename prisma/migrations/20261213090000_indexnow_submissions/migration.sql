-- Additive IndexNow outbox. Does not change catalog, orders, or pricing.
CREATE TABLE "IndexNowSubmission" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "urlsJson" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastStatus" INTEGER,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IndexNowSubmission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "IndexNowSubmission_dedupeKey_key" ON "IndexNowSubmission"("dedupeKey");
CREATE INDEX "IndexNowSubmission_status_createdAt_idx" ON "IndexNowSubmission"("status", "createdAt");
