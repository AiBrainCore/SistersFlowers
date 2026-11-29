-- CreateTable
CREATE TABLE "CardPrintProfile" (
    "id" TEXT NOT NULL,
    "printerKey" TEXT NOT NULL,
    "hostKey" TEXT NOT NULL DEFAULT 'default',
    "gapWidthMm" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "outerMarginMm" DOUBLE PRECISION NOT NULL DEFAULT 8,
    "gapSafetyMm" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "pass1OffsetXMm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pass1OffsetYMm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pass2OffsetXMm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pass2OffsetYMm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardPrintProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CardPrintProfile_printerKey_hostKey_key" ON "CardPrintProfile"("printerKey", "hostKey");
