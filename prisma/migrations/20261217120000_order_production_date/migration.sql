-- AlterTable
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "productionDate" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Order_productionDate_idx" ON "Order"("productionDate");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Order_branchId_productionDate_idx" ON "Order"("branchId", "productionDate");

-- Backfill: same calendar day as delivery by default.
UPDATE "Order"
SET "productionDate" = "deliveryDate"
WHERE "productionDate" IS NULL
  AND "deliveryDate" IS NOT NULL
  AND "deliveryDate" <> '';

-- Early morning deliveries (before 10:00 Saigon clock) → previous calendar day.
-- Uses deliveryDate - 1 day via timestamp math (Asia/Saigon has no DST).
UPDATE "Order"
SET "productionDate" = to_char(
  (("deliveryDate" || 'T12:00:00+07:00')::timestamptz - interval '1 day')
    AT TIME ZONE 'Asia/Saigon',
  'YYYY-MM-DD'
)
WHERE "deliveryDate" IS NOT NULL
  AND "deliveryDate" <> ''
  AND "deliveryTime" IS NOT NULL
  AND (
    "deliveryTime" ~ '^(0?[0-9])[:hH]'
  );
