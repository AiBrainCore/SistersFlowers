-- Correct only active same-day orders matching the former automatic early
-- delivery rule. Preserve completed/historical orders and other staff overrides.
UPDATE "Order"
SET "productionDate" = "deliveryDate"
WHERE "status" IN ('new', 'awaiting_delivery_quote', 'waiting', 'making', 'confirmed', 'preparing')
  AND "deliveryDate" = to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')
  AND "productionDate" = to_char((("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh') - interval '1 day', 'YYYY-MM-DD')
  AND "deliveryTime" ~ '^0?[0-9][[:space:]]*[:hH]';
