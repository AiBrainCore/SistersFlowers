-- Additive tables for the catalog AI queue. Existing products are not enrolled or changed.
CREATE TABLE "CatalogAiState" (
    "productId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'full',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "errorCode" TEXT,
    "lastError" TEXT,
    "copy" JSONB NOT NULL DEFAULT '{}',
    "aiCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "staffGroups" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogAiState_pkey" PRIMARY KEY ("productId")
);

CREATE TABLE "CatalogAiUsage" (
    "day" TEXT NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costMicros" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogAiUsage_pkey" PRIMARY KEY ("day")
);

CREATE TABLE "CatalogAiControl" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "pausedUntil" TIMESTAMP(3),
    "pauseReason" TEXT,
    "pauseDetail" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CatalogAiControl_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CatalogAiState_status_nextAttemptAt_idx" ON "CatalogAiState"("status", "nextAttemptAt");

ALTER TABLE "CatalogAiState" ADD CONSTRAINT "CatalogAiState_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CatalogAiState" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CatalogAiUsage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CatalogAiControl" ENABLE ROW LEVEL SECURITY;
