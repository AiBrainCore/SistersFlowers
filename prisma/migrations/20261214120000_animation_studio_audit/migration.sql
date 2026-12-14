-- Lease heartbeat and preserved paid-generation consent scope.
ALTER TABLE "AnimJob" ADD COLUMN "consentScope" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimJob" ADD COLUMN "heartbeatAt" TIMESTAMP(3);

-- Previously approved paid jobs were marked queued while the provider stayed disabled.
-- Move those rows to an explicit non-executable status. Do not queue them.
UPDATE "AnimJob"
SET "status" = 'approved_pending_activation'
WHERE "paid" = true
  AND "status" = 'queued'
  AND "errorCode" = 'paid_provider_disabled';
