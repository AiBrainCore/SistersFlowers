-- Nullable additive column: existing orders and issued invoices remain unchanged.
ALTER TABLE "OrderItem" ADD COLUMN "nameVi" TEXT;
