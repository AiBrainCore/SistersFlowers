-- Product guest likes + star ratings (for UI + Product aggregateRating).
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "likeCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "ratingSum" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "ratingCount" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "ProductVote" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "visitorKey" TEXT NOT NULL,
    "liked" BOOLEAN NOT NULL DEFAULT false,
    "stars" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProductVote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ProductVote_productId_visitorKey_key"
  ON "ProductVote"("productId", "visitorKey");

CREATE INDEX IF NOT EXISTS "ProductVote_productId_liked_idx"
  ON "ProductVote"("productId", "liked");

CREATE INDEX IF NOT EXISTS "ProductVote_productId_stars_idx"
  ON "ProductVote"("productId", "stars");

CREATE INDEX IF NOT EXISTS "Product_likeCount_idx" ON "Product"("likeCount");
CREATE INDEX IF NOT EXISTS "Product_ratingCount_idx" ON "Product"("ratingCount");

DO $$ BEGIN
  ALTER TABLE "ProductVote"
    ADD CONSTRAINT "ProductVote_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "Product"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
