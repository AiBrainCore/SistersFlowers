-- Animation Studio 2.0 Phase B: episode versioning (non-destructive).

CREATE TABLE "AnimEpisodeVersion" (
    "id" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "changeNotes" TEXT NOT NULL DEFAULT '',
    "videoAssetId" TEXT NOT NULL DEFAULT '',
    "thumbnailAssetId" TEXT NOT NULL DEFAULT '',
    "soundtrackAssetId" TEXT NOT NULL DEFAULT '',
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "approvalStatus" TEXT NOT NULL DEFAULT 'draft',
    "approvedAt" TIMESTAMP(3),
    "approvedByStaffId" TEXT,
    "rejectionReason" TEXT NOT NULL DEFAULT '',
    "isActiveMaster" BOOLEAN NOT NULL DEFAULT false,
    "productionManifestJson" TEXT NOT NULL DEFAULT '{}',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimEpisodeVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimEpisodeVersion_episodeId_versionNumber_key" ON "AnimEpisodeVersion"("episodeId", "versionNumber");
CREATE INDEX "AnimEpisodeVersion_episodeId_approvalStatus_idx" ON "AnimEpisodeVersion"("episodeId", "approvalStatus");
CREATE INDEX "AnimEpisodeVersion_episodeId_isActiveMaster_idx" ON "AnimEpisodeVersion"("episodeId", "isActiveMaster");

ALTER TABLE "AnimEpisodeVersion" ADD CONSTRAINT "AnimEpisodeVersion_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
