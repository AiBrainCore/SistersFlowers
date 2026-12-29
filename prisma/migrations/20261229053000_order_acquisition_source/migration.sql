-- Keep customer acquisition attribution separate from the shop/studio order channel.
ALTER TABLE "Order"
  ADD COLUMN "acquisitionSource" TEXT,
  ADD COLUMN "acquisitionSourceDetail" TEXT;
