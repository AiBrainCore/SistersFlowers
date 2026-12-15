CREATE TABLE "AnimProviderSecret" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "authTag" TEXT NOT NULL,
    "salt" TEXT NOT NULL,
    "updatedByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnimProviderSecret_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AnimProviderSecret_provider_key" ON "AnimProviderSecret"("provider");
