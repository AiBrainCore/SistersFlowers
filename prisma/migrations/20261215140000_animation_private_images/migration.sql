CREATE TABLE "AnimPrivateImageImport" (
    "id" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "packageHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'imported',
    "report" TEXT NOT NULL DEFAULT '{}',
    "createdByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimPrivateImageImport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AnimPrivateImageItem" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "referenceId" TEXT NOT NULL DEFAULT '',
    "relativePath" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "characterKey" TEXT NOT NULL DEFAULT '',
    "view" TEXT NOT NULL DEFAULT 'board',
    "status" TEXT NOT NULL DEFAULT 'candidate',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimPrivateImageItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimPrivateImageImport_seriesId_packageHash_key" ON "AnimPrivateImageImport"("seriesId", "packageHash");
CREATE INDEX "AnimPrivateImageImport_seriesId_createdAt_idx" ON "AnimPrivateImageImport"("seriesId", "createdAt");
CREATE UNIQUE INDEX "AnimPrivateImageItem_importId_relativePath_key" ON "AnimPrivateImageItem"("importId", "relativePath");
CREATE INDEX "AnimPrivateImageItem_seriesId_characterKey_status_idx" ON "AnimPrivateImageItem"("seriesId", "characterKey", "status");

ALTER TABLE "AnimPrivateImageImport" ADD CONSTRAINT "AnimPrivateImageImport_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimPrivateImageItem" ADD CONSTRAINT "AnimPrivateImageItem_importId_fkey" FOREIGN KEY ("importId") REFERENCES "AnimPrivateImageImport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AnimPrivateImageItem" ADD CONSTRAINT "AnimPrivateImageItem_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AnimSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
