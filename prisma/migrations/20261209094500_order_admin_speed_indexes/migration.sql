-- Admin board / dashboard / alert query indexes
CREATE INDEX IF NOT EXISTS "Order_createdAt_idx" ON "Order"("createdAt");
CREATE INDEX IF NOT EXISTS "Order_status_idx" ON "Order"("status");
CREATE INDEX IF NOT EXISTS "Order_paymentStatus_acknowledgedAt_idx" ON "Order"("paymentStatus", "acknowledgedAt");
CREATE INDEX IF NOT EXISTS "Order_zone_idx" ON "Order"("zone");
CREATE INDEX IF NOT EXISTS "Order_customerId_idx" ON "Order"("customerId");
CREATE INDEX IF NOT EXISTS "Order_source_createdAt_idx" ON "Order"("source", "createdAt");
CREATE INDEX IF NOT EXISTS "Order_branchId_deliveryDate_idx" ON "Order"("branchId", "deliveryDate");
CREATE INDEX IF NOT EXISTS "OrderItem_orderId_idx" ON "OrderItem"("orderId");
