-- Per-seller e-invoice settings. No provider credentials or invoice numbers.
CREATE TABLE IF NOT EXISTS "SellerInvoiceConfig" (
  "id" TEXT NOT NULL,
  "sellerId" TEXT NOT NULL,
  "provider" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'disabled',
  "externalAccount" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SellerInvoiceConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SellerInvoiceConfig_sellerId_key"
  ON "SellerInvoiceConfig"("sellerId");

DO $$ BEGIN
  ALTER TABLE "SellerInvoiceConfig"
    ADD CONSTRAINT "SellerInvoiceConfig_sellerId_fkey"
    FOREIGN KEY ("sellerId") REFERENCES "Seller"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "SellerInvoiceConfig" ENABLE ROW LEVEL SECURITY;
