-- Legal sellers for Da Nang and Da Lat. Existing orders stay unassigned.
CREATE TABLE IF NOT EXISTS "Seller" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "entityKind" TEXT NOT NULL DEFAULT 'company',
  "legalNameVi" TEXT NOT NULL DEFAULT '',
  "legalNameEn" TEXT NOT NULL DEFAULT '',
  "taxCode" TEXT NOT NULL DEFAULT '',
  "addressVi" TEXT NOT NULL DEFAULT '',
  "addressEn" TEXT NOT NULL DEFAULT '',
  "phoneDisplay" TEXT NOT NULL DEFAULT '',
  "email" TEXT NOT NULL DEFAULT '',
  "verifiedAt" TIMESTAMP(3),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Seller_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Seller_slug_key" ON "Seller"("slug");

ALTER TABLE "Branch" ADD COLUMN IF NOT EXISTS "sellerId" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "sellerId" TEXT;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "sellerSnapshot" TEXT;
ALTER TABLE "PaymentAccount" ADD COLUMN IF NOT EXISTS "sellerId" TEXT;

CREATE INDEX IF NOT EXISTS "Order_sellerId_idx" ON "Order"("sellerId");
CREATE INDEX IF NOT EXISTS "Branch_sellerId_idx" ON "Branch"("sellerId");
CREATE INDEX IF NOT EXISTS "PaymentAccount_sellerId_idx" ON "PaymentAccount"("sellerId");

DO $$ BEGIN
  ALTER TABLE "Branch" ADD CONSTRAINT "Branch_sellerId_fkey"
    FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Order" ADD CONSTRAINT "Order_sellerId_fkey"
    FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "PaymentAccount" ADD CONSTRAINT "PaymentAccount_sellerId_fkey"
    FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

INSERT INTO "Seller" (
  "id", "slug", "entityKind", "legalNameVi", "legalNameEn", "taxCode",
  "addressVi", "addressEn", "phoneDisplay", "email", "verifiedAt", "active", "updatedAt"
) VALUES (
  'seller_tnhh_danang',
  'tnhh-da-nang',
  'company',
  'CÔNG TY TNHH SISTERS FLOWERS',
  'CÔNG TY TNHH SISTERS FLOWERS',
  '0402369164',
  '53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam',
  '53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam',
  '0327 453 536',
  'info@sistersflowers.vn',
  CURRENT_TIMESTAMP,
  true,
  CURRENT_TIMESTAMP
) ON CONFLICT ("slug") DO NOTHING;

-- Da Lat household details are entered in admin. Do not invent a tax code or bank.
INSERT INTO "Seller" (
  "id", "slug", "entityKind", "legalNameVi", "legalNameEn", "taxCode",
  "addressVi", "addressEn", "phoneDisplay", "email", "verifiedAt", "active", "updatedAt"
) VALUES (
  'seller_hkd_dalat',
  'hkd-da-lat',
  'household',
  '',
  '',
  '',
  '',
  '',
  '',
  '',
  NULL,
  true,
  CURRENT_TIMESTAMP
) ON CONFLICT ("slug") DO NOTHING;

UPDATE "Branch" AS branch
SET "sellerId" = seller."id"
FROM "City" AS city, "Seller" AS seller
WHERE branch."cityId" = city."id"
  AND branch."sellerId" IS NULL
  AND city."slug" = 'danang'
  AND seller."slug" = 'tnhh-da-nang';

UPDATE "Branch" AS branch
SET "sellerId" = seller."id"
FROM "City" AS city, "Seller" AS seller
WHERE branch."cityId" = city."id"
  AND branch."sellerId" IS NULL
  AND city."slug" = 'dalat'
  AND seller."slug" = 'hkd-da-lat';

ALTER TABLE "Seller" ENABLE ROW LEVEL SECURITY;
