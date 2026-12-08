-- Idempotency token for studio order create (double-tap protection)
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "createNonce" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Order_createNonce_key" ON "Order"("createNonce");
