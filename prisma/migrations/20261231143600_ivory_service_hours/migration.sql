ALTER TABLE "IvoryConversation" ADD COLUMN "nightStaffRequestedAt" TIMESTAMP(3);
CREATE TABLE "IvoryServiceSettings" (
    "id" TEXT NOT NULL DEFAULT 'danang',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "opensAt" TEXT NOT NULL DEFAULT '07:00',
    "closesAt" TEXT NOT NULL DEFAULT '21:00',
    "simpleMinutes" INTEGER NOT NULL DEFAULT 45,
    "mediumMinutes" INTEGER NOT NULL DEFAULT 90,
    "complexMinutes" INTEGER NOT NULL DEFAULT 120,
    "deliveryMinutes" INTEGER NOT NULL DEFAULT 45,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "IvoryServiceSettings_pkey" PRIMARY KEY ("id")
);
