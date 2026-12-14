CREATE TABLE "AnimEpisodeProduction" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'awaiting_script',
    "currentStep" TEXT NOT NULL DEFAULT 'script',
    "scriptRevisionId" TEXT NOT NULL DEFAULT '',
    "storyboardRevisionId" TEXT NOT NULL DEFAULT '',
    "timelineId" TEXT NOT NULL DEFAULT '',
    "payload" TEXT NOT NULL DEFAULT '{}',
    "estimatedCostMicros" BIGINT NOT NULL DEFAULT 0,
    "actualCostMicros" BIGINT NOT NULL DEFAULT 0,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "retryLimit" INTEGER NOT NULL DEFAULT 3,
    "leaseUntil" TIMESTAMP(3),
    "errorCode" TEXT NOT NULL DEFAULT '',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimEpisodeProduction_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimEpisodeProduction_episodeId_version_key" ON "AnimEpisodeProduction"("episodeId", "version");
CREATE INDEX "AnimEpisodeProduction_seriesId_episodeId_createdAt_idx" ON "AnimEpisodeProduction"("seriesId", "episodeId", "createdAt");

ALTER TABLE "AnimEpisodeProduction" ADD CONSTRAINT "AnimEpisodeProduction_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
