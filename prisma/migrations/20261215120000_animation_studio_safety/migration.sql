ALTER TABLE "AnimSeries" ADD COLUMN "cityScope" TEXT NOT NULL DEFAULT 'both';

ALTER TABLE "AnimMediaRequest" ADD COLUMN "simulation" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnimMediaRequest" ADD COLUMN "providerEndpoint" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimMediaRequest" ADD COLUMN "referenceSnapshot" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimMediaRequest" ADD COLUMN "billedCostMicros" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "AnimMediaRequest" ADD COLUMN "retryOfId" TEXT NOT NULL DEFAULT '';

ALTER TABLE "AnimVoiceTake" ADD COLUMN "audioKind" TEXT NOT NULL DEFAULT 'mock_silent';
ALTER TABLE "AnimVoiceTake" ADD COLUMN "productionApproved" BOOLEAN NOT NULL DEFAULT false;

UPDATE "AnimVoiceTake"
SET "status" = 'language_reviewed', "productionApproved" = false
WHERE "status" = 'approved' AND "audioKind" = 'mock_silent';

CREATE UNIQUE INDEX "AnimCharacterReference_one_approved"
ON "AnimCharacterReference" ("seriesId", "characterKey", "view")
WHERE "status" = 'approved' AND "characterKey" <> '';
