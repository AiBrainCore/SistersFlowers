ALTER TABLE "AnimProviderAssetGrant" ADD COLUMN "fetchCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AnimProviderAssetGrant" ADD COLUMN "consumedAt" TIMESTAMP(3);

CREATE TABLE "AnimPilotPermit" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "modelIds" TEXT NOT NULL,
    "referenceAssetId" TEXT NOT NULL DEFAULT '',
    "referenceSha256" TEXT NOT NULL DEFAULT '',
    "maxCostMicros" BIGINT NOT NULL,
    "maxShots" INTEGER NOT NULL,
    "estimatedCostMicros" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "approvedByStaffId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimPilotPermit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimModelComparison" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "referenceAssetId" TEXT NOT NULL DEFAULT '',
    "referenceSha256" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "itemsJson" TEXT NOT NULL DEFAULT '[]',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimModelComparison_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnimPilotPermit_seriesId_status_idx" ON "AnimPilotPermit"("seriesId", "status");
CREATE INDEX "AnimModelComparison_seriesId_createdAt_idx" ON "AnimModelComparison"("seriesId", "createdAt");

ALTER TABLE "AnimPilotPermit" ADD CONSTRAINT "AnimPilotPermit_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimModelComparison" ADD CONSTRAINT "AnimModelComparison_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
