-- CreateTable
CREATE TABLE "AnimCreativeRevision" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "canonState" TEXT NOT NULL DEFAULT 'draft',
    "payload" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'edit',
    "importId" TEXT,
    "createdByStaffId" TEXT,
    "approvedByStaffId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimCreativeRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AnimCreativeImport" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "packageHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'applied',
    "report" TEXT NOT NULL DEFAULT '{}',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimCreativeImport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimCreativeRevision_scope_targetId_version_key" ON "AnimCreativeRevision"("scope", "targetId", "version");
CREATE INDEX "AnimCreativeRevision_seriesId_scope_targetId_idx" ON "AnimCreativeRevision"("seriesId", "scope", "targetId");
CREATE INDEX "AnimCreativeRevision_importId_idx" ON "AnimCreativeRevision"("importId");
CREATE UNIQUE INDEX "AnimCreativeImport_seriesId_packageHash_key" ON "AnimCreativeImport"("seriesId", "packageHash");
CREATE INDEX "AnimCreativeImport_seriesId_createdAt_idx" ON "AnimCreativeImport"("seriesId", "createdAt");

ALTER TABLE "AnimCreativeRevision" ADD CONSTRAINT "AnimCreativeRevision_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimCreativeImport" ADD CONSTRAINT "AnimCreativeImport_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AnimCreativeRevision" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AnimCreativeImport" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "AnimCreativeRevision" FROM anon;
    REVOKE ALL ON TABLE "AnimCreativeImport" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "AnimCreativeRevision" FROM authenticated;
    REVOKE ALL ON TABLE "AnimCreativeImport" FROM authenticated;
  END IF;
END $$;
