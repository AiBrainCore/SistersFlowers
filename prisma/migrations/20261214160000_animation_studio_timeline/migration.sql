-- CreateTable
CREATE TABLE "AnimTimeline" (
    "id" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "durationMs" INTEGER NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "audioAssetId" TEXT,
    "logoAssetId" TEXT,
    "createdByStaffId" TEXT,
    "approvedByStaffId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimTimeline_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimScene" (
    "id" TEXT NOT NULL,
    "timelineId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "durationMs" INTEGER NOT NULL,

    CONSTRAINT "AnimScene_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimShot" (
    "id" TEXT NOT NULL,
    "sceneId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "cameraFraming" TEXT NOT NULL,
    "assetId" TEXT,
    "cropMode" TEXT NOT NULL DEFAULT 'cover',
    "cropX" INTEGER NOT NULL DEFAULT 50,
    "cropY" INTEGER NOT NULL DEFAULT 50,
    "transition" TEXT NOT NULL DEFAULT 'cut',
    "transitionMs" INTEGER NOT NULL DEFAULT 0,
    "logoSafe" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "AnimShot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimDialogueCue" (
    "id" TEXT NOT NULL,
    "shotId" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "audioAssetId" TEXT,

    CONSTRAINT "AnimDialogueCue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimSubtitleCue" (
    "id" TEXT NOT NULL,
    "shotId" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'en',
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "safeBottomPx" INTEGER NOT NULL DEFAULT 180,
    "safeMarginPx" INTEGER NOT NULL DEFAULT 72,

    CONSTRAINT "AnimSubtitleCue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AnimTimeline_episodeId_revision_key" ON "AnimTimeline"("episodeId", "revision");

-- CreateIndex
CREATE INDEX "AnimTimeline_episodeId_status_idx" ON "AnimTimeline"("episodeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnimScene_timelineId_sortOrder_key" ON "AnimScene"("timelineId", "sortOrder");

-- CreateIndex
CREATE INDEX "AnimScene_timelineId_idx" ON "AnimScene"("timelineId");

-- CreateIndex
CREATE UNIQUE INDEX "AnimShot_sceneId_sortOrder_key" ON "AnimShot"("sceneId", "sortOrder");

-- CreateIndex
CREATE INDEX "AnimShot_sceneId_idx" ON "AnimShot"("sceneId");

-- CreateIndex
CREATE INDEX "AnimShot_assetId_idx" ON "AnimShot"("assetId");

-- CreateIndex
CREATE INDEX "AnimDialogueCue_shotId_language_idx" ON "AnimDialogueCue"("shotId", "language");

-- CreateIndex
CREATE INDEX "AnimSubtitleCue_shotId_language_idx" ON "AnimSubtitleCue"("shotId", "language");

-- AddForeignKey
ALTER TABLE "AnimTimeline" ADD CONSTRAINT "AnimTimeline_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimScene" ADD CONSTRAINT "AnimScene_timelineId_fkey" FOREIGN KEY ("timelineId") REFERENCES "AnimTimeline"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimShot" ADD CONSTRAINT "AnimShot_sceneId_fkey" FOREIGN KEY ("sceneId") REFERENCES "AnimScene"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimDialogueCue" ADD CONSTRAINT "AnimDialogueCue_shotId_fkey" FOREIGN KEY ("shotId") REFERENCES "AnimShot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimSubtitleCue" ADD CONSTRAINT "AnimSubtitleCue_shotId_fkey" FOREIGN KEY ("shotId") REFERENCES "AnimShot"("id") ON DELETE CASCADE ON UPDATE CASCADE;
