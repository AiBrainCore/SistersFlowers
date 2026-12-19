-- Pin compose inputs, separate billed spend from internal accounting, and serialize timeline compose.
ALTER TABLE "AnimJob" ADD COLUMN "composeManifest" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimJob" ADD COLUMN "composeManifestHash" TEXT NOT NULL DEFAULT '';
ALTER TABLE "AnimJob" ADD COLUMN "billedCostMicros" BIGINT NOT NULL DEFAULT 0;
ALTER TABLE "AnimJob" ADD COLUMN "costKind" TEXT NOT NULL DEFAULT 'internal';

CREATE TABLE "AnimComposeLock" (
    "id" TEXT NOT NULL,
    "holder" TEXT NOT NULL,
    "leaseUntil" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimComposeLock_pkey" PRIMARY KEY ("id")
);
