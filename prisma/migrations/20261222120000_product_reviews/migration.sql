-- Written product reviews. Star-only votes stay in ProductVote.
CREATE TABLE IF NOT EXISTS "ProductReview" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "visitorKey" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "displayName" TEXT,
    "locale" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "moderatedAt" TIMESTAMP(3),
    CONSTRAINT "ProductReview_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ProductReview_stars_check" CHECK ("stars" >= 1 AND "stars" <= 5),
    CONSTRAINT "ProductReview_status_check" CHECK ("status" IN ('pending', 'approved', 'hidden'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProductReview_productId_visitorKey_key"
  ON "ProductReview"("productId", "visitorKey");

CREATE INDEX IF NOT EXISTS "ProductReview_productId_status_createdAt_idx"
  ON "ProductReview"("productId", "status", "createdAt");

CREATE INDEX IF NOT EXISTS "ProductReview_status_createdAt_idx"
  ON "ProductReview"("status", "createdAt");

DO $$ BEGIN
  ALTER TABLE "ProductReview"
    ADD CONSTRAINT "ProductReview_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "Product"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "ProductReview" ENABLE ROW LEVEL SECURITY;
