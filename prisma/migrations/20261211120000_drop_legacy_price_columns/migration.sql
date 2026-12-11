-- Phase 4B: drop unread legacy price columns (ONE PRICE + Promotions).
-- Keeps Product.price / priceSm / priceMd / priceLg and ProductCityAvailability.available.

-- Product: legacy XL + compare-at “was” prices (sale badges now from Promotions)
ALTER TABLE "Product" DROP COLUMN IF EXISTS "priceGrand";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "compareAtPrice";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "compareAtSm";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "compareAtMd";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "compareAtLg";
ALTER TABLE "Product" DROP COLUMN IF EXISTS "compareAtGrand";

-- City assortment: drop unused override price columns
ALTER TABLE "ProductCityAvailability" DROP COLUMN IF EXISTS "priceOverride";
ALTER TABLE "ProductCityAvailability" DROP COLUMN IF EXISTS "priceSm";
ALTER TABLE "ProductCityAvailability" DROP COLUMN IF EXISTS "priceMd";
ALTER TABLE "ProductCityAvailability" DROP COLUMN IF EXISTS "priceLg";
ALTER TABLE "ProductCityAvailability" DROP COLUMN IF EXISTS "priceGrand";
