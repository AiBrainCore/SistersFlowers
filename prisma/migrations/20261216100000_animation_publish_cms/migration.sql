-- Additive CMS / publishing fields. No destructive drops.
-- Series publish surface
ALTER TABLE "AnimSeries" ADD COLUMN IF NOT EXISTS "publishStatus" TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE "AnimSeries" ADD COLUMN IF NOT EXISTS "coverAssetId" TEXT NOT NULL DEFAULT '';

-- Episode publish + media linkage (duration stays Int; CMS allows longer masters in app validation)
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "synopsisEn" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "synopsisVi" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "synopsisRu" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "synopsisKo" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "synopsisZh" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "publishStatus" TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "posterAssetId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "thumbnailAssetId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "masterVideoAssetId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "subtitleAssetId" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "primaryLocale" TEXT NOT NULL DEFAULT 'vi';
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "publishedAt" TIMESTAMP(3);
ALTER TABLE "AnimEpisode" ADD COLUMN IF NOT EXISTS "publishedByStaffId" TEXT;

CREATE INDEX IF NOT EXISTS "AnimSeries_publishStatus_idx" ON "AnimSeries"("publishStatus");
CREATE INDEX IF NOT EXISTS "AnimEpisode_publishStatus_publishedAt_idx" ON "AnimEpisode"("publishStatus", "publishedAt");

-- Episode parts (short cuts of a master)
CREATE TABLE IF NOT EXISTS "AnimEpisodePart" (
    "id" TEXT NOT NULL,
    "episodeId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL DEFAULT '',
    "titleVi" TEXT NOT NULL DEFAULT '',
    "titleRu" TEXT NOT NULL DEFAULT '',
    "titleKo" TEXT NOT NULL DEFAULT '',
    "titleZh" TEXT NOT NULL DEFAULT '',
    "durationSec" INTEGER NOT NULL,
    "videoAssetId" TEXT NOT NULL DEFAULT '',
    "thumbnailAssetId" TEXT NOT NULL DEFAULT '',
    "publishStatus" TEXT NOT NULL DEFAULT 'draft',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimEpisodePart_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AnimEpisodePart_episodeId_number_key" ON "AnimEpisodePart"("episodeId", "number");
CREATE UNIQUE INDEX IF NOT EXISTS "AnimEpisodePart_episodeId_slug_key" ON "AnimEpisodePart"("episodeId", "slug");
CREATE INDEX IF NOT EXISTS "AnimEpisodePart_episodeId_publishStatus_idx" ON "AnimEpisodePart"("episodeId", "publishStatus");

DO $$ BEGIN
  ALTER TABLE "AnimEpisodePart" ADD CONSTRAINT "AnimEpisodePart_episodeId_fkey"
    FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Idempotent finished production package imports (no paid generation)
CREATE TABLE IF NOT EXISTS "AnimProductionPackageImport" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "episodeId" TEXT,
    "packageKey" TEXT NOT NULL,
    "manifestVersion" TEXT NOT NULL,
    "manifestJson" TEXT NOT NULL,
    "reportJson" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'dry_run',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimProductionPackageImport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AnimProductionPackageImport_seriesId_packageKey_key"
  ON "AnimProductionPackageImport"("seriesId", "packageKey");
CREATE INDEX IF NOT EXISTS "AnimProductionPackageImport_seriesId_createdAt_idx"
  ON "AnimProductionPackageImport"("seriesId", "createdAt");
CREATE INDEX IF NOT EXISTS "AnimProductionPackageImport_episodeId_idx"
  ON "AnimProductionPackageImport"("episodeId");

DO $$ BEGIN
  ALTER TABLE "AnimProductionPackageImport" ADD CONSTRAINT "AnimProductionPackageImport_seriesId_fkey"
    FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "AnimProductionPackageImport" ADD CONSTRAINT "AnimProductionPackageImport_episodeId_fkey"
    FOREIGN KEY ("episodeId") REFERENCES "AnimEpisode"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
