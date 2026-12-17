-- Legacy studio orders created before Accept removal: treat create as Waiting.
-- Web unpaid / awaiting bank confirmation keep acknowledgedAt NULL (board New).
UPDATE "Order"
SET "acknowledgedAt" = COALESCE("acknowledgedAt", "createdAt", NOW())
WHERE "source" = 'studio'
  AND "acknowledgedAt" IS NULL
  AND "status" NOT IN ('cancelled', 'exception');
