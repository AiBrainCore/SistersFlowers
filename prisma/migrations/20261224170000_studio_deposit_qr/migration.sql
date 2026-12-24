-- Studio orders can be saved before the deposit arrives, then collect
-- deposit and balance as separate VietQR payments on the same order.
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "depositRequired" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "balanceMethod" TEXT NOT NULL DEFAULT 'vietqr';
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "paymentSetupError" TEXT;

ALTER TABLE "PaymentIntent" ADD COLUMN IF NOT EXISTS "purpose" TEXT NOT NULL DEFAULT 'full';
ALTER TABLE "PaymentIntent" ADD COLUMN IF NOT EXISTS "sellerId" TEXT;
ALTER TABLE "PaymentIntent" ADD COLUMN IF NOT EXISTS "confirmedBy" TEXT;
ALTER TABLE "PaymentIntent" ADD COLUMN IF NOT EXISTS "bankTxnId" TEXT;

ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "sellerId" TEXT;
ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'VND';
ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "reference" TEXT;
ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "status" TEXT NOT NULL DEFAULT 'confirmed';
ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "confirmedBy" TEXT;
ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "bankTxnId" TEXT;
ALTER TABLE "OrderPayment" ADD COLUMN IF NOT EXISTS "intentId" TEXT;

CREATE INDEX IF NOT EXISTS "PaymentIntent_orderId_purpose_status_idx"
  ON "PaymentIntent" ("orderId", "purpose", "status");
CREATE INDEX IF NOT EXISTS "OrderPayment_reference_idx"
  ON "OrderPayment" ("reference");
