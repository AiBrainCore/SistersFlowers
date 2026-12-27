-- Additive migration. Existing orders remain untracked historical orders.
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "billingDetails" JSONB,
ADD COLUMN     "financeTracked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Order" ALTER COLUMN "financeTracked" SET DEFAULT true;

-- AlterTable
ALTER TABLE "SellerInvoiceConfig" ADD COLUMN     "allowRetail" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "certificateRef" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "credentialRef" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "invoiceSeries" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "invoiceTemplate" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "taxRegime" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'original',
    "status" TEXT NOT NULL DEFAULT 'processing',
    "idempotencyKey" TEXT NOT NULL,
    "originalId" TEXT,
    "reason" TEXT,
    "provider" TEXT NOT NULL,
    "providerAccount" TEXT NOT NULL DEFAULT '',
    "providerReference" TEXT,
    "invoiceNumber" TEXT,
    "invoiceSeries" TEXT,
    "invoiceTemplate" TEXT,
    "taxAuthorityCode" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "total" INTEGER NOT NULL,
    "taxTotal" INTEGER,
    "sellerSnapshot" JSONB NOT NULL,
    "buyerSnapshot" JSONB NOT NULL,
    "lines" JSONB NOT NULL,
    "taxSnapshot" JSONB NOT NULL,
    "handedOverAt" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3),
    "pdfUrl" TEXT,
    "xmlUrl" TEXT,
    "viewUrl" TEXT,
    "pdfData" BYTEA,
    "xmlData" TEXT,
    "lastError" TEXT,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "reviewReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InvoiceAttempt" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "InvoiceAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderFinanceEvent" (
    "id" TEXT NOT NULL,
    "sequence" SERIAL NOT NULL,
    "orderId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amount" INTEGER,
    "method" TEXT,
    "note" TEXT,
    "actor" TEXT NOT NULL,
    "idempotencyKey" TEXT,

    CONSTRAINT "OrderFinanceEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerTaxRule" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "itemSlug" TEXT NOT NULL DEFAULT '',
    "treatment" TEXT NOT NULL,
    "rateBasisPoints" INTEGER,
    "priceMode" TEXT NOT NULL DEFAULT 'inclusive',
    "validFrom" TIMESTAMP(3) NOT NULL,
    "validTo" TIMESTAMP(3),
    "confirmedBy" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerTaxRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_idempotencyKey_key" ON "Invoice"("idempotencyKey");

-- CreateIndex
CREATE INDEX "Invoice_orderId_idx" ON "Invoice"("orderId");

-- CreateIndex
CREATE INDEX "Invoice_sellerId_mode_status_idx" ON "Invoice"("sellerId", "mode", "status");

-- CreateIndex
CREATE INDEX "Invoice_originalId_idx" ON "Invoice"("originalId");

-- CreateIndex
CREATE INDEX "InvoiceAttempt_invoiceId_startedAt_idx" ON "InvoiceAttempt"("invoiceId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "OrderFinanceEvent_sequence_key" ON "OrderFinanceEvent"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "OrderFinanceEvent_idempotencyKey_key" ON "OrderFinanceEvent"("idempotencyKey");

-- CreateIndex
CREATE INDEX "OrderFinanceEvent_orderId_recordedAt_idx" ON "OrderFinanceEvent"("orderId", "recordedAt");

-- CreateIndex
CREATE INDEX "SellerTaxRule_sellerId_category_validFrom_idx" ON "SellerTaxRule"("sellerId", "category", "validFrom");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_originalId_fkey" FOREIGN KEY ("originalId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceAttempt" ADD CONSTRAINT "InvoiceAttempt_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderFinanceEvent" ADD CONSTRAINT "OrderFinanceEvent_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerTaxRule" ADD CONSTRAINT "SellerTaxRule_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- One original invoice per order and mode. Corrections reference the original.
CREATE UNIQUE INDEX "Invoice_one_original_per_order_mode" ON "Invoice"("orderId", "mode") WHERE "kind" = 'original';
CREATE UNIQUE INDEX "Invoice_official_number_per_seller" ON "Invoice"("sellerId", COALESCE("invoiceSeries", ''), "invoiceNumber")
  WHERE "mode" = 'official' AND "invoiceNumber" IS NOT NULL;

ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_mode_check" CHECK ("mode" IN ('official', 'test'));
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_kind_check" CHECK (
  ("kind" = 'original' AND "originalId" IS NULL) OR
  ("kind" IN ('adjustment', 'replacement') AND "originalId" IS NOT NULL)
);
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_status_check" CHECK ("status" IN ('processing', 'issued', 'failed', 'adjusted', 'replaced'));
ALTER TABLE "OrderFinanceEvent" ADD CONSTRAINT "OrderFinanceEvent_refund_check" CHECK ("type" <> 'refund' OR ("amount" IS NOT NULL AND "amount" > 0));
ALTER TABLE "SellerTaxRule" ADD CONSTRAINT "SellerTaxRule_period_check" CHECK ("validTo" IS NULL OR "validTo" > "validFrom");
ALTER TABLE "SellerTaxRule" ADD CONSTRAINT "SellerTaxRule_rate_check" CHECK ("rateBasisPoints" IS NULL OR "rateBasisPoints" BETWEEN 0 AND 10000);

-- Record handover for every existing status-changing code path.
CREATE FUNCTION sf_order_finance_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  now_utc timestamp(3) := (clock_timestamp() AT TIME ZONE 'UTC');
BEGIN
  IF NEW."status" IS DISTINCT FROM OLD."status" THEN
    IF NEW."status" IN ('delivered', 'completed') AND OLD."status" NOT IN ('delivered', 'completed') THEN
      INSERT INTO "OrderFinanceEvent" ("id", "orderId", "type", "occurredAt", "recordedAt", "actor")
      VALUES (gen_random_uuid()::text, NEW."id", 'handed_over', now_utc, now_utc, 'order_status');
    ELSIF OLD."status" IN ('delivered', 'completed') AND NEW."status" NOT IN ('delivered', 'completed') THEN
      INSERT INTO "OrderFinanceEvent" ("id", "orderId", "type", "occurredAt", "recordedAt", "actor")
      VALUES (gen_random_uuid()::text, NEW."id", 'handover_reverted', now_utc, now_utc, 'order_status');
    END IF;
  END IF;

  IF NEW."status" IS DISTINCT FROM OLD."status"
     OR NEW."deliveryTotal" IS DISTINCT FROM OLD."deliveryTotal"
     OR NEW."sellerId" IS DISTINCT FROM OLD."sellerId"
     OR NEW."sellerSnapshot" IS DISTINCT FROM OLD."sellerSnapshot"
     OR (NEW."paymentStatus" = 'refunded' AND OLD."paymentStatus" IS DISTINCT FROM 'refunded') THEN
    IF (NEW."status" = 'cancelled' AND OLD."status" <> 'cancelled')
       OR (OLD."status" IN ('delivered', 'completed') AND NEW."status" NOT IN ('delivered', 'completed'))
       OR NEW."deliveryTotal" IS DISTINCT FROM OLD."deliveryTotal"
       OR NEW."sellerId" IS DISTINCT FROM OLD."sellerId"
       OR NEW."sellerSnapshot" IS DISTINCT FROM OLD."sellerSnapshot"
       OR (NEW."paymentStatus" = 'refunded' AND OLD."paymentStatus" IS DISTINCT FROM 'refunded') THEN
      UPDATE "Invoice"
         SET "needsReview" = true,
             "reviewReason" = CASE
               WHEN NEW."status" = 'cancelled' THEN 'order_cancelled'
               WHEN NEW."paymentStatus" = 'refunded' AND OLD."paymentStatus" <> 'refunded' THEN 'refund'
               WHEN NEW."sellerId" IS DISTINCT FROM OLD."sellerId" OR NEW."sellerSnapshot" IS DISTINCT FROM OLD."sellerSnapshot" THEN 'seller_changed'
               WHEN NEW."deliveryTotal" IS DISTINCT FROM OLD."deliveryTotal" THEN 'order_total_changed'
               ELSE 'handover_reverted' END,
             "updatedAt" = now_utc
       WHERE "orderId" = NEW."id" AND "status" <> 'replaced';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "Order_finance_status"
AFTER UPDATE ON "Order"
FOR EACH ROW EXECUTE FUNCTION sf_order_finance_status();

CREATE FUNCTION sf_order_billing_lock() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW."billingDetails" IS DISTINCT FROM OLD."billingDetails"
     AND EXISTS (SELECT 1 FROM "Invoice" WHERE "orderId" = OLD."id" AND "mode" = 'official') THEN
    RAISE EXCEPTION 'invoice_billing_locked';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "Order_billing_lock"
BEFORE UPDATE OF "billingDetails" ON "Order"
FOR EACH ROW EXECUTE FUNCTION sf_order_billing_lock();

CREATE FUNCTION sf_invoice_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'invoice_delete_forbidden';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (
      SELECT 1 FROM "Order" o WHERE o."id" = NEW."orderId" AND o."sellerId" = NEW."sellerId"
    ) THEN
      RAISE EXCEPTION 'invoice_seller_mismatch';
    END IF;
    IF NEW."originalId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "Invoice" i WHERE i."id" = NEW."originalId"
        AND i."orderId" = NEW."orderId" AND i."sellerId" = NEW."sellerId" AND i."mode" = NEW."mode"
    ) THEN
      RAISE EXCEPTION 'invoice_correction_mismatch';
    END IF;
    RETURN NEW;
  END IF;

  IF (NEW."orderId", NEW."sellerId", NEW."mode", NEW."kind", NEW."idempotencyKey", NEW."originalId",
      NEW."provider", NEW."providerAccount", NEW."currency", NEW."total", NEW."taxTotal",
      NEW."sellerSnapshot", NEW."buyerSnapshot", NEW."lines", NEW."taxSnapshot", NEW."handedOverAt")
     IS DISTINCT FROM
     (OLD."orderId", OLD."sellerId", OLD."mode", OLD."kind", OLD."idempotencyKey", OLD."originalId",
      OLD."provider", OLD."providerAccount", OLD."currency", OLD."total", OLD."taxTotal",
      OLD."sellerSnapshot", OLD."buyerSnapshot", OLD."lines", OLD."taxSnapshot", OLD."handedOverAt") THEN
    RAISE EXCEPTION 'invoice_immutable';
  END IF;

  IF OLD."status" IN ('issued', 'adjusted', 'replaced') THEN
    IF (NEW."invoiceNumber", NEW."invoiceSeries", NEW."invoiceTemplate", NEW."taxAuthorityCode", NEW."issuedAt", NEW."providerReference")
       IS DISTINCT FROM
       (OLD."invoiceNumber", OLD."invoiceSeries", OLD."invoiceTemplate", OLD."taxAuthorityCode", OLD."issuedAt", OLD."providerReference") THEN
      RAISE EXCEPTION 'invoice_immutable';
    END IF;
    IF NEW."status" NOT IN ('issued', 'adjusted', 'replaced') OR (OLD."status" = 'replaced' AND NEW."status" <> 'replaced') THEN
      RAISE EXCEPTION 'invoice_invalid_transition';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "Invoice_immutable"
BEFORE INSERT OR UPDATE OR DELETE ON "Invoice"
FOR EACH ROW EXECUTE FUNCTION sf_invoice_immutable();

CREATE FUNCTION sf_finance_event_immutable() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'finance_event_immutable';
END $$;

CREATE TRIGGER "OrderFinanceEvent_immutable"
BEFORE UPDATE ON "OrderFinanceEvent"
FOR EACH ROW EXECUTE FUNCTION sf_finance_event_immutable();

ALTER TABLE "Invoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "InvoiceAttempt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderFinanceEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SellerTaxRule" ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON TABLE "Invoice", "InvoiceAttempt", "OrderFinanceEvent", "SellerTaxRule" FROM %I', r);
    END IF;
  END LOOP;
END $$;
