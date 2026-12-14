ALTER TABLE "AnimEpisodeProduction" ADD COLUMN "leaseToken" TEXT NOT NULL DEFAULT '';

CREATE TABLE "AnimVisualCanon" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "versionLabel" TEXT NOT NULL,
    "sourceAssetId" TEXT NOT NULL,
    "sourceSha256" TEXT NOT NULL,
    "sourceFileName" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'recorded',
    "traits" TEXT NOT NULL DEFAULT '{}',
    "scaleAssetId" TEXT NOT NULL DEFAULT '',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimVisualCanon_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimVisualCanon_seriesId_versionLabel_key" ON "AnimVisualCanon"("seriesId", "versionLabel");
CREATE INDEX "AnimVisualCanon_seriesId_createdAt_idx" ON "AnimVisualCanon"("seriesId", "createdAt");

ALTER TABLE "AnimVisualCanon" ADD CONSTRAINT "AnimVisualCanon_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AnimAnimationClip" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "characterKey" TEXT NOT NULL,
    "emotion" TEXT NOT NULL DEFAULT '',
    "action" TEXT NOT NULL DEFAULT '',
    "costume" TEXT NOT NULL DEFAULT '',
    "durationMs" INTEGER NOT NULL,
    "assetId" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "reuseCount" INTEGER NOT NULL DEFAULT 0,
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimAnimationClip_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnimAnimationClip_seriesId_characterKey_idx" ON "AnimAnimationClip"("seriesId", "characterKey");
CREATE INDEX "AnimAnimationClip_seriesId_emotion_action_idx" ON "AnimAnimationClip"("seriesId", "emotion", "action");

ALTER TABLE "AnimAnimationClip" ADD CONSTRAINT "AnimAnimationClip_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
