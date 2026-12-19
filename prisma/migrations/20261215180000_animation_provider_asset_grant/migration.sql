CREATE TABLE "AnimProviderAssetGrant" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnimProviderAssetGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimProviderAssetGrant_tokenHash_key" ON "AnimProviderAssetGrant"("tokenHash");
CREATE INDEX "AnimProviderAssetGrant_requestId_expiresAt_idx" ON "AnimProviderAssetGrant"("requestId", "expiresAt");
