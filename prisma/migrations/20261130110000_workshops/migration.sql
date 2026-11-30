-- CreateTable
CREATE TABLE "Workshop" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "accentColor" TEXT NOT NULL DEFAULT '#C24712',
    "organizerName" TEXT NOT NULL DEFAULT 'Sisters Flowers',
    "citySlug" TEXT NOT NULL DEFAULT 'danang',
    "venueName" TEXT NOT NULL DEFAULT '',
    "venueAddress" TEXT NOT NULL DEFAULT '',
    "venueAddressConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "mapsUrl" TEXT NOT NULL DEFAULT '',
    "coverImage" TEXT,
    "coverAlt" JSONB NOT NULL DEFAULT '{}',
    "title" JSONB NOT NULL,
    "excerpt" JSONB NOT NULL DEFAULT '{}',
    "description" JSONB NOT NULL DEFAULT '{}',
    "program" JSONB NOT NULL DEFAULT '{}',
    "whatYouGet" JSONB NOT NULL DEFAULT '{}',
    "terms" JSONB NOT NULL DEFAULT '{}',
    "cancelPolicy" JSONB NOT NULL DEFAULT '{}',
    "paymentNotes" JSONB NOT NULL DEFAULT '{}',
    "afterNotes" JSONB NOT NULL DEFAULT '{}',
    "certificateEnabled" BOOLEAN NOT NULL DEFAULT false,
    "certificateName" JSONB NOT NULL DEFAULT '{}',
    "certificateDesc" JSONB NOT NULL DEFAULT '{}',
    "pendingFlags" JSONB NOT NULL DEFAULT '{}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workshop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkshopSlugRedirect" (
    "id" TEXT NOT NULL,
    "fromSlug" TEXT NOT NULL,
    "workshopId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkshopSlugRedirect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkshopPartner" (
    "id" TEXT NOT NULL,
    "workshopId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL DEFAULT '',
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkshopPartner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkshopMedia" (
    "id" TEXT NOT NULL,
    "workshopId" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'image',
    "url" TEXT NOT NULL,
    "alt" JSONB NOT NULL DEFAULT '{}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkshopMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkshopSession" (
    "id" TEXT NOT NULL,
    "workshopId" TEXT NOT NULL,
    "sessionDate" TIMESTAMP(3) NOT NULL,
    "startTime" TEXT,
    "capacity" INTEGER NOT NULL DEFAULT 20,
    "label" JSONB NOT NULL DEFAULT '{}',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkshopSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkshopPackage" (
    "id" TEXT NOT NULL,
    "workshopId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "description" JSONB NOT NULL DEFAULT '{}',
    "priceVnd" INTEGER,
    "priceConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "adultsDefault" INTEGER NOT NULL DEFAULT 1,
    "childrenDefault" INTEGER NOT NULL DEFAULT 0,
    "treesIncluded" INTEGER NOT NULL DEFAULT 1,
    "drinksIncluded" INTEGER NOT NULL DEFAULT 0,
    "snacksIncluded" INTEGER NOT NULL DEFAULT 0,
    "certificatesCount" INTEGER NOT NULL DEFAULT 0,
    "childAgeMax" INTEGER,
    "extrasNote" JSONB NOT NULL DEFAULT '{}',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "WorkshopPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkshopRegistration" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "workshopId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'vi',
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "adults" INTEGER NOT NULL,
    "children" INTEGER NOT NULL DEFAULT 0,
    "seats" INTEGER NOT NULL,
    "trees" INTEGER NOT NULL DEFAULT 1,
    "drinkChoice" TEXT NOT NULL DEFAULT '',
    "allergies" TEXT NOT NULL DEFAULT '',
    "photoConsent" BOOLEAN NOT NULL DEFAULT false,
    "totalVnd" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'held',
    "paymentStatus" TEXT NOT NULL DEFAULT 'unpaid',
    "holdExpiresAt" TIMESTAMP(3),
    "orderId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkshopRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Workshop_slug_key" ON "Workshop"("slug");

-- CreateIndex
CREATE INDEX "Workshop_status_publishedAt_idx" ON "Workshop"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "Workshop_citySlug_idx" ON "Workshop"("citySlug");

-- CreateIndex
CREATE UNIQUE INDEX "WorkshopSlugRedirect_fromSlug_key" ON "WorkshopSlugRedirect"("fromSlug");

-- CreateIndex
CREATE INDEX "WorkshopSlugRedirect_workshopId_idx" ON "WorkshopSlugRedirect"("workshopId");

-- CreateIndex
CREATE INDEX "WorkshopPartner_workshopId_sortOrder_idx" ON "WorkshopPartner"("workshopId", "sortOrder");

-- CreateIndex
CREATE INDEX "WorkshopMedia_workshopId_kind_sortOrder_idx" ON "WorkshopMedia"("workshopId", "kind", "sortOrder");

-- CreateIndex
CREATE INDEX "WorkshopSession_workshopId_sessionDate_idx" ON "WorkshopSession"("workshopId", "sessionDate");

-- CreateIndex
CREATE INDEX "WorkshopPackage_workshopId_sortOrder_idx" ON "WorkshopPackage"("workshopId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "WorkshopPackage_workshopId_slug_key" ON "WorkshopPackage"("workshopId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "WorkshopRegistration_reference_key" ON "WorkshopRegistration"("reference");

-- CreateIndex
CREATE INDEX "WorkshopRegistration_workshopId_sessionId_status_idx" ON "WorkshopRegistration"("workshopId", "sessionId", "status");

-- CreateIndex
CREATE INDEX "WorkshopRegistration_sessionId_status_holdExpiresAt_idx" ON "WorkshopRegistration"("sessionId", "status", "holdExpiresAt");

-- CreateIndex
CREATE INDEX "WorkshopRegistration_orderId_idx" ON "WorkshopRegistration"("orderId");

-- CreateIndex
CREATE INDEX "WorkshopRegistration_reference_idx" ON "WorkshopRegistration"("reference");

-- AddForeignKey
ALTER TABLE "WorkshopSlugRedirect" ADD CONSTRAINT "WorkshopSlugRedirect_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopPartner" ADD CONSTRAINT "WorkshopPartner_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopMedia" ADD CONSTRAINT "WorkshopMedia_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopSession" ADD CONSTRAINT "WorkshopSession_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopPackage" ADD CONSTRAINT "WorkshopPackage_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopRegistration" ADD CONSTRAINT "WorkshopRegistration_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopRegistration" ADD CONSTRAINT "WorkshopRegistration_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WorkshopSession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopRegistration" ADD CONSTRAINT "WorkshopRegistration_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "WorkshopPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopRegistration" ADD CONSTRAINT "WorkshopRegistration_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
