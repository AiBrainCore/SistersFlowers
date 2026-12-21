-- Activate the owner-confirmed distance policy for both cities.
-- Coordinates come from the existing Google Business pins already published on the site.

UPDATE "DeliveryEngineSettings"
SET
  "active" = true,
  "baseDistanceMeters" = 5000,
  "baseFeeVnd" = 30000,
  "additionalKmFeeVnd" = 6000,
  "freeDeliveryEnabled" = true,
  "freeDeliveryThresholdVnd" = 1000000,
  "freeDeliveryDistanceMeters" = 5000,
  "freeDeliveryMode" = 'FREE_WITHIN_RADIUS',
  "roundingStepVnd" = 1000,
  "pricingVersion" = "pricingVersion" + 1,
  "updatedAt" = NOW()
WHERE "id" = 'default';

INSERT INTO "DeliveryEngineSettings" (
  "id",
  "active",
  "baseDistanceMeters",
  "baseFeeVnd",
  "additionalKmFeeVnd",
  "freeDeliveryEnabled",
  "freeDeliveryThresholdVnd",
  "freeDeliveryDistanceMeters",
  "freeDeliveryMode",
  "roundingStepVnd",
  "vehicle",
  "quoteTtlSeconds",
  "pricingVersion",
  "dailyRequestLimit",
  "updatedAt"
)
SELECT
  'default',
  true,
  5000,
  30000,
  6000,
  true,
  1000000,
  5000,
  'FREE_WITHIN_RADIUS',
  1000,
  'motorcycle',
  900,
  1,
  1500,
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM "DeliveryEngineSettings" WHERE "id" = 'default'
);

UPDATE "Branch" AS b
SET
  "latitude" = 16.0414349,
  "longitude" = 108.2117846,
  "coordinatesConfirmedAt" = COALESCE(b."coordinatesConfirmedAt", NOW())
FROM "City" AS c
WHERE b."cityId" = c."id"
  AND c."slug" = 'danang'
  AND b."isPrimary" = true
  AND b."latitude" IS NULL
  AND b."longitude" IS NULL;

UPDATE "Branch" AS b
SET
  "latitude" = 11.949064,
  "longitude" = 108.431574,
  "coordinatesConfirmedAt" = COALESCE(b."coordinatesConfirmedAt", NOW())
FROM "City" AS c
WHERE b."cityId" = c."id"
  AND c."slug" = 'dalat'
  AND b."isPrimary" = true
  AND b."latitude" IS NULL
  AND b."longitude" IS NULL;
