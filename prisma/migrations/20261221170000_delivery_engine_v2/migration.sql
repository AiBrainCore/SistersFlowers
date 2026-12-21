-- Additive Delivery Engine V2 fields. Safe to apply with the feature flag off.

ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION;
ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION;
ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "coordinatesConfirmedAt" TIMESTAMP(3);
ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "deliveryActive" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "deliveryDistanceMeters" INTEGER;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "deliveryPricingVersion" INTEGER;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "deliveryProvider" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "deliveryQuotedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "deliveryLat" DOUBLE PRECISION;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "deliveryLng" DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS "DeliveryEngineSettings" (
    "id" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "baseDistanceMeters" INTEGER NOT NULL DEFAULT 5000,
    "baseFeeVnd" INTEGER NOT NULL DEFAULT 30000,
    "additionalKmFeeVnd" INTEGER NOT NULL DEFAULT 5000,
    "freeDeliveryEnabled" BOOLEAN NOT NULL DEFAULT true,
    "freeDeliveryThresholdVnd" INTEGER NOT NULL DEFAULT 1000000,
    "freeDeliveryDistanceMeters" INTEGER NOT NULL DEFAULT 5000,
    "freeDeliveryMode" TEXT NOT NULL DEFAULT 'FREE_BASE_DISTANCE',
    "roundingStepVnd" INTEGER NOT NULL DEFAULT 1000,
    "maxDistanceMeters" INTEGER,
    "vehicle" TEXT NOT NULL DEFAULT 'motorcycle',
    "quoteTtlSeconds" INTEGER NOT NULL DEFAULT 900,
    "pricingVersion" INTEGER NOT NULL DEFAULT 1,
    "dailyRequestLimit" INTEGER NOT NULL DEFAULT 1500,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DeliveryEngineSettings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DeliveryApiUsage" (
    "id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "okCount" INTEGER NOT NULL DEFAULT 0,
    "errorCount" INTEGER NOT NULL DEFAULT 0,
    "totalMs" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DeliveryApiUsage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DeliveryApiUsage_day_kind_key" ON "DeliveryApiUsage"("day", "kind");
