-- Daily Google review snapshots (OpenAI web-search cron → homepage).
CREATE TABLE IF NOT EXISTS "GooglePlaceSnapshot" (
    "id" TEXT NOT NULL,
    "placeId" TEXT NOT NULL,
    "rating" DOUBLE PRECISION,
    "reviewCount" INTEGER,
    "reviewsJson" JSONB NOT NULL DEFAULT '[]',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GooglePlaceSnapshot_pkey" PRIMARY KEY ("id")
);
