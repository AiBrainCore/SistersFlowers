ALTER TABLE "AnimStudioSetting" ADD COLUMN "shotLimitMicros" BIGINT NOT NULL DEFAULT 2000000;
ALTER TABLE "AnimStudioSetting" ADD COLUMN "paidMediaEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnimStudioSetting" ADD COLUMN "paidVoiceEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AnimStudioSetting" ADD COLUMN "paidLipSyncEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "AnimMediaRequest" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "shotKey" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "modelId" TEXT NOT NULL,
    "modelVersion" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "referenceAssetId" TEXT NOT NULL DEFAULT '',
    "referenceSha256" TEXT NOT NULL DEFAULT '',
    "inputHash" TEXT NOT NULL,
    "durationSec" INTEGER NOT NULL DEFAULT 5,
    "aspectRatio" TEXT NOT NULL DEFAULT '9:16',
    "resolution" TEXT NOT NULL DEFAULT '720p',
    "estimatedCostMicros" BIGINT NOT NULL,
    "actualCostMicros" BIGINT,
    "retryLimit" INTEGER NOT NULL DEFAULT 3,
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "outputAssetId" TEXT,
    "errorCode" TEXT NOT NULL DEFAULT '',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimMediaRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimVoiceProfile" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "characterKey" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'vi',
    "direction" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "cloningAllowed" BOOLEAN NOT NULL DEFAULT false,
    "consentRecorded" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimVoiceProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimVoiceTake" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "characterKey" TEXT NOT NULL,
    "profileVersion" INTEGER NOT NULL,
    "emotion" TEXT NOT NULL,
    "dialogueVi" TEXT NOT NULL,
    "subtitleEn" TEXT NOT NULL,
    "startMs" INTEGER NOT NULL,
    "endMs" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "languageReview" TEXT NOT NULL DEFAULT 'pending',
    "audioAssetId" TEXT,
    "lipSyncStatus" TEXT NOT NULL DEFAULT 'not_requested',
    "estimatedCostMicros" BIGINT NOT NULL DEFAULT 0,
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimVoiceTake_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimCharacterReference" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "characterId" TEXT,
    "characterKey" TEXT NOT NULL DEFAULT '',
    "assetId" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'candidate',
    "view" TEXT NOT NULL DEFAULT 'board',
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'candidate',
    "sha256" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "relativeScale" TEXT NOT NULL DEFAULT '',
    "createdByStaffId" TEXT,
    "decidedByStaffId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimCharacterReference_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimShotCast" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "shotKey" TEXT NOT NULL,
    "characterKey" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL DEFAULT '',
    "costume" TEXT NOT NULL DEFAULT '',
    "expression" TEXT NOT NULL DEFAULT '',
    "pose" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimShotCast_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimVisualReview" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "shotKey" TEXT NOT NULL,
    "generatedAssetId" TEXT NOT NULL DEFAULT '',
    "referenceId" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reason" TEXT NOT NULL DEFAULT '',
    "retryCount" INTEGER NOT NULL DEFAULT 0,
    "reviewedByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimVisualReview_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimMediaRequest_jobId_key" ON "AnimMediaRequest"("jobId");
CREATE INDEX "AnimMediaRequest_seriesId_createdAt_idx" ON "AnimMediaRequest"("seriesId", "createdAt");
CREATE INDEX "AnimMediaRequest_episodeId_shotKey_idx" ON "AnimMediaRequest"("episodeId", "shotKey");
CREATE INDEX "AnimMediaRequest_inputHash_idx" ON "AnimMediaRequest"("inputHash");
CREATE UNIQUE INDEX "AnimVoiceProfile_seriesId_characterKey_version_key" ON "AnimVoiceProfile"("seriesId", "characterKey", "version");
CREATE INDEX "AnimVoiceProfile_seriesId_characterKey_idx" ON "AnimVoiceProfile"("seriesId", "characterKey");
CREATE INDEX "AnimVoiceTake_episodeId_characterKey_idx" ON "AnimVoiceTake"("episodeId", "characterKey");
CREATE INDEX "AnimVoiceTake_seriesId_createdAt_idx" ON "AnimVoiceTake"("seriesId", "createdAt");
CREATE INDEX "AnimCharacterReference_seriesId_characterKey_status_idx" ON "AnimCharacterReference"("seriesId", "characterKey", "status");
CREATE INDEX "AnimCharacterReference_assetId_idx" ON "AnimCharacterReference"("assetId");
CREATE INDEX "AnimShotCast_episodeId_shotKey_idx" ON "AnimShotCast"("episodeId", "shotKey");
CREATE INDEX "AnimVisualReview_episodeId_shotKey_createdAt_idx" ON "AnimVisualReview"("episodeId", "shotKey", "createdAt");

ALTER TABLE "AnimMediaRequest" ADD CONSTRAINT "AnimMediaRequest_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimVoiceProfile" ADD CONSTRAINT "AnimVoiceProfile_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimVoiceTake" ADD CONSTRAINT "AnimVoiceTake_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimCharacterReference" ADD CONSTRAINT "AnimCharacterReference_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimShotCast" ADD CONSTRAINT "AnimShotCast_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimVisualReview" ADD CONSTRAINT "AnimVisualReview_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnimMediaRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnimVoiceProfile" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnimVoiceTake" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnimCharacterReference" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnimShotCast" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnimVisualReview" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "AnimMediaRequest" FROM anon;
    REVOKE ALL ON TABLE "AnimVoiceProfile" FROM anon;
    REVOKE ALL ON TABLE "AnimVoiceTake" FROM anon;
    REVOKE ALL ON TABLE "AnimCharacterReference" FROM anon;
    REVOKE ALL ON TABLE "AnimShotCast" FROM anon;
    REVOKE ALL ON TABLE "AnimVisualReview" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "AnimMediaRequest" FROM authenticated;
    REVOKE ALL ON TABLE "AnimVoiceProfile" FROM authenticated;
    REVOKE ALL ON TABLE "AnimVoiceTake" FROM authenticated;
    REVOKE ALL ON TABLE "AnimCharacterReference" FROM authenticated;
    REVOKE ALL ON TABLE "AnimShotCast" FROM authenticated;
    REVOKE ALL ON TABLE "AnimVisualReview" FROM authenticated;
  END IF;
END $$;
