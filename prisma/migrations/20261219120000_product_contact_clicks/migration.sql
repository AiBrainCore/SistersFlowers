CREATE TABLE "ProductContactClick" (
  "productSlug" TEXT NOT NULL, "citySlug" TEXT NOT NULL, "channel" TEXT NOT NULL,
  "day" TEXT NOT NULL, "count" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "ProductContactClick_pkey" PRIMARY KEY ("productSlug", "citySlug", "channel", "day")
);
CREATE INDEX "ProductContactClick_day_idx" ON "ProductContactClick"("day");
ALTER TABLE "ProductContactClick" ENABLE ROW LEVEL SECURITY;
CREATE TABLE "ProductContactSettings" (
  "citySlug" TEXT PRIMARY KEY, "zaloUrl" TEXT NOT NULL, "messengerUrl" TEXT NOT NULL,
  "whatsappDigits" TEXT NOT NULL, "phoneDigits" TEXT NOT NULL
);
ALTER TABLE "ProductContactSettings" ENABLE ROW LEVEL SECURITY;
