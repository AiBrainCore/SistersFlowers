-- Harden IndexNow queue without changing catalog, orders, or payments.
-- Safe if the previous IndexNow table is empty or already deployed.

ALTER TABLE "IndexNowSubmission" DROP CONSTRAINT IF EXISTS "IndexNowSubmission_dedupeKey_key";
DROP INDEX IF EXISTS "IndexNowSubmission_dedupeKey_key";

ALTER TABLE "IndexNowSubmission" ADD COLUMN IF NOT EXISTS "claimToken" TEXT;
ALTER TABLE "IndexNowSubmission" ADD COLUMN IF NOT EXISTS "claimedAt" TIMESTAMP(3);
ALTER TABLE "IndexNowSubmission" ADD COLUMN IF NOT EXISTS "leaseUntil" TIMESTAMP(3);
ALTER TABLE "IndexNowSubmission" ADD COLUMN IF NOT EXISTS "batchResultsJson" TEXT;

CREATE INDEX IF NOT EXISTS "IndexNowSubmission_dedupeKey_status_idx"
  ON "IndexNowSubmission"("dedupeKey", "status");
CREATE INDEX IF NOT EXISTS "IndexNowSubmission_status_leaseUntil_idx"
  ON "IndexNowSubmission"("status", "leaseUntil");

-- Coalesce only identical work that has not been sent yet.
CREATE UNIQUE INDEX IF NOT EXISTS "IndexNowSubmission_active_dedupe_key"
  ON "IndexNowSubmission"("dedupeKey")
  WHERE "status" IN ('pending', 'held');
