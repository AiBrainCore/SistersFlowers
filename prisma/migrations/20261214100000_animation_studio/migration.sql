-- CreateTable
CREATE TABLE "AnimStudioSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "paidGenerationEnabled" BOOLEAN NOT NULL DEFAULT false,
    "publishingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "episodeLimitMicros" BIGINT NOT NULL DEFAULT 5000000,
    "dayLimitMicros" BIGINT NOT NULL DEFAULT 20000000,
    "monthLimitMicros" BIGINT NOT NULL DEFAULT 100000000,
    "updatedByStaffId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimStudioSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimSeries" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleVi" TEXT NOT NULL,
    "titleRu" TEXT NOT NULL DEFAULT '',
    "titleKo" TEXT NOT NULL DEFAULT '',
    "titleZh" TEXT NOT NULL DEFAULT '',
    "synopsisEn" TEXT NOT NULL DEFAULT '',
    "synopsisVi" TEXT NOT NULL DEFAULT '',
    "synopsisRu" TEXT NOT NULL DEFAULT '',
    "synopsisKo" TEXT NOT NULL DEFAULT '',
    "synopsisZh" TEXT NOT NULL DEFAULT '',
    "bibleNotes" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimSeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimSeason" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "titleEn" TEXT NOT NULL DEFAULT '',
    "titleVi" TEXT NOT NULL DEFAULT '',
    "titleRu" TEXT NOT NULL DEFAULT '',
    "titleKo" TEXT NOT NULL DEFAULT '',
    "titleZh" TEXT NOT NULL DEFAULT '',
    "episodeTarget" INTEGER NOT NULL DEFAULT 20,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimSeason_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimEpisode" (
    "id" TEXT NOT NULL,
    "seasonId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "titleVi" TEXT NOT NULL,
    "titleRu" TEXT NOT NULL DEFAULT '',
    "titleKo" TEXT NOT NULL DEFAULT '',
    "titleZh" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "durationTargetSec" INTEGER NOT NULL DEFAULT 40,
    "currentScriptVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimEpisode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimScriptVersion" (
    "id" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "createdByStaffId" TEXT,
    "approvedByStaffId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimScriptVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimCharacter" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameVi" TEXT NOT NULL,
    "nameRu" TEXT NOT NULL DEFAULT '',
    "nameKo" TEXT NOT NULL DEFAULT '',
    "nameZh" TEXT NOT NULL DEFAULT '',
    "roleNote" TEXT NOT NULL DEFAULT '',
    "consistencyNotes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimCharacter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimAsset" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT,
    "characterId" TEXT,
    "episodeId" TEXT,
    "kind" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'private',
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'upload',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimApproval" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "requestedByStaffId" TEXT,
    "decidedByStaffId" TEXT,
    "decidedAt" TIMESTAMP(3),
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimJob" (
    "id" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'mock',
    "providerJobId" TEXT,
    "paid" BOOLEAN NOT NULL DEFAULT false,
    "estimatedCostMicros" BIGINT NOT NULL,
    "reservedCostMicros" BIGINT NOT NULL DEFAULT 0,
    "actualCostMicros" BIGINT,
    "approvalId" TEXT,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "claimToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "outputAssetId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimJobEvent" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "fromStatus" TEXT NOT NULL,
    "toStatus" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimJobEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimBudgetReservation" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "amountMicros" BIGINT NOT NULL,
    "capturedMicros" BIGINT NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'held',
    "dayKey" TEXT NOT NULL,
    "monthKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimBudgetReservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimBudgetWindow" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "reservedMicros" BIGINT NOT NULL DEFAULT 0,
    "spentMicros" BIGINT NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimBudgetWindow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimWebhookEvent" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimMockSubmission" (
    "id" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "providerJobId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "resultJson" TEXT NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimMockSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AnimSeries_slug_key" ON "AnimSeries"("slug");

-- CreateIndex
CREATE INDEX "AnimSeries_status_idx" ON "AnimSeries"("status");

-- CreateIndex
CREATE INDEX "AnimSeason_seriesId_idx" ON "AnimSeason"("seriesId");

-- CreateIndex
CREATE UNIQUE INDEX "AnimSeason_seriesId_number_key" ON "AnimSeason"("seriesId", "number");

-- CreateIndex
CREATE INDEX "AnimEpisode_seasonId_status_idx" ON "AnimEpisode"("seasonId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnimEpisode_seasonId_number_key" ON "AnimEpisode"("seasonId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "AnimEpisode_seasonId_slug_key" ON "AnimEpisode"("seasonId", "slug");

-- CreateIndex
CREATE INDEX "AnimScriptVersion_episodeId_status_idx" ON "AnimScriptVersion"("episodeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnimScriptVersion_episodeId_version_key" ON "AnimScriptVersion"("episodeId", "version");

-- CreateIndex
CREATE INDEX "AnimCharacter_seriesId_idx" ON "AnimCharacter"("seriesId");

-- CreateIndex
CREATE UNIQUE INDEX "AnimCharacter_seriesId_key_key" ON "AnimCharacter"("seriesId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "AnimAsset_storageKey_key" ON "AnimAsset"("storageKey");

-- CreateIndex
CREATE INDEX "AnimAsset_seriesId_idx" ON "AnimAsset"("seriesId");

-- CreateIndex
CREATE INDEX "AnimAsset_characterId_idx" ON "AnimAsset"("characterId");

-- CreateIndex
CREATE INDEX "AnimAsset_episodeId_idx" ON "AnimAsset"("episodeId");

-- CreateIndex
CREATE INDEX "AnimAsset_sha256_idx" ON "AnimAsset"("sha256");

-- CreateIndex
CREATE INDEX "AnimApproval_targetType_targetId_kind_idx" ON "AnimApproval"("targetType", "targetId", "kind");

-- CreateIndex
CREATE INDEX "AnimApproval_status_createdAt_idx" ON "AnimApproval"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnimJob_idempotencyKey_key" ON "AnimJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AnimJob_status_leaseUntil_idx" ON "AnimJob"("status", "leaseUntil");

-- CreateIndex
CREATE INDEX "AnimJob_episodeId_createdAt_idx" ON "AnimJob"("episodeId", "createdAt");

-- CreateIndex
CREATE INDEX "AnimJob_provider_providerJobId_idx" ON "AnimJob"("provider", "providerJobId");

-- CreateIndex
CREATE INDEX "AnimJobEvent_jobId_createdAt_idx" ON "AnimJobEvent"("jobId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AnimBudgetReservation_jobId_key" ON "AnimBudgetReservation"("jobId");

-- CreateIndex
CREATE INDEX "AnimBudgetReservation_episodeId_status_idx" ON "AnimBudgetReservation"("episodeId", "status");

-- CreateIndex
CREATE INDEX "AnimBudgetReservation_dayKey_status_idx" ON "AnimBudgetReservation"("dayKey", "status");

-- CreateIndex
CREATE INDEX "AnimBudgetReservation_monthKey_status_idx" ON "AnimBudgetReservation"("monthKey", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AnimBudgetWindow_scope_scopeKey_key" ON "AnimBudgetWindow"("scope", "scopeKey");

-- CreateIndex
CREATE UNIQUE INDEX "AnimWebhookEvent_provider_eventId_key" ON "AnimWebhookEvent"("provider", "eventId");

-- CreateIndex
CREATE UNIQUE INDEX "AnimMockSubmission_idempotencyKey_key" ON "AnimMockSubmission"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "AnimMockSubmission_providerJobId_key" ON "AnimMockSubmission"("providerJobId");

-- AddForeignKey
ALTER TABLE "AnimSeason" ADD CONSTRAINT "AnimSeason_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimEpisode" ADD CONSTRAINT "AnimEpisode_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "AnimSeason"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimScriptVersion" ADD CONSTRAINT "AnimScriptVersion_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimCharacter" ADD CONSTRAINT "AnimCharacter_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimAsset" ADD CONSTRAINT "AnimAsset_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimAsset" ADD CONSTRAINT "AnimAsset_characterId_fkey" FOREIGN KEY ("characterId") REFERENCES "AnimCharacter"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimAsset" ADD CONSTRAINT "AnimAsset_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimJob" ADD CONSTRAINT "AnimJob_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimJobEvent" ADD CONSTRAINT "AnimJobEvent_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AnimJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimBudgetReservation" ADD CONSTRAINT "AnimBudgetReservation_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "AnimJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnimBudgetReservation" ADD CONSTRAINT "AnimBudgetReservation_episodeId_fkey" FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Non-negative money and private-only assets.
ALTER TABLE "AnimStudioSetting"
  ADD CONSTRAINT "AnimStudioSetting_limits_positive"
  CHECK ("episodeLimitMicros" > 0 AND "dayLimitMicros" > 0 AND "monthLimitMicros" > 0);

ALTER TABLE "AnimBudgetWindow"
  ADD CONSTRAINT "AnimBudgetWindow_nonnegative"
  CHECK ("reservedMicros" >= 0 AND "spentMicros" >= 0);

ALTER TABLE "AnimBudgetReservation"
  ADD CONSTRAINT "AnimBudgetReservation_nonnegative"
  CHECK ("amountMicros" >= 0 AND "capturedMicros" >= 0);

ALTER TABLE "AnimJob"
  ADD CONSTRAINT "AnimJob_cost_nonnegative"
  CHECK ("estimatedCostMicros" >= 0 AND "reservedCostMicros" >= 0);

ALTER TABLE "AnimAsset"
  ADD CONSTRAINT "AnimAsset_private_only"
  CHECK ("visibility" = 'private');

-- Defense in depth for the Supabase Data API. Prisma uses the table owner.
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'AnimStudioSetting',
    'AnimSeries',
    'AnimSeason',
    'AnimEpisode',
    'AnimScriptVersion',
    'AnimCharacter',
    'AnimAsset',
    'AnimApproval',
    'AnimJob',
    'AnimJobEvent',
    'AnimBudgetReservation',
    'AnimBudgetWindow',
    'AnimWebhookEvent',
    'AnimMockSubmission'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE format('REVOKE ALL ON TABLE %I FROM anon', tbl);
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON TABLE %I FROM authenticated', tbl);
    END IF;
  END LOOP;
END $$;
