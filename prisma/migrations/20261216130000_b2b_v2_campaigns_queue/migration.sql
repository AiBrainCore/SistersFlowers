-- B2B V2: interests, emergency stop, campaigns, durable send queue.

CREATE TABLE "B2bContactInterest" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "interestKey" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "B2bContactInterest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "B2bContactInterest_contactId_interestKey_key" ON "B2bContactInterest"("contactId", "interestKey");
CREATE INDEX "B2bContactInterest_interestKey_idx" ON "B2bContactInterest"("interestKey");

ALTER TABLE "B2bContactInterest" ADD CONSTRAINT "B2bContactInterest_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "B2bContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "B2bSendControl" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "emergencyStop" BOOLEAN NOT NULL DEFAULT true,
    "emergencyStopReason" TEXT NOT NULL DEFAULT 'Default stop until owner enables B2B sending',
    "emergencyStoppedAt" TIMESTAMP(3),
    "emergencyStoppedByStaffId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "B2bSendControl_pkey" PRIMARY KEY ("id")
);

INSERT INTO "B2bSendControl" ("id", "emergencyStop", "emergencyStopReason", "emergencyStoppedAt", "updatedAt")
VALUES ('default', true, 'Default stop until owner enables B2B sending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

CREATE TABLE "B2bCampaign" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'advertising',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "templateKey" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL DEFAULT 1,
    "subjectSnapshot" TEXT NOT NULL DEFAULT '',
    "contentFingerprint" TEXT NOT NULL DEFAULT '',
    "audienceFingerprint" TEXT NOT NULL DEFAULT '',
    "approvalFingerprint" TEXT NOT NULL DEFAULT '',
    "intervalSeconds" INTEGER NOT NULL DEFAULT 120,
    "dailyLimit" INTEGER NOT NULL DEFAULT 40,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "segmentFilter" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "approvedAt" TIMESTAMP(3),
    "approvedByStaffId" TEXT,
    "startedAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdByStaffId" TEXT,
    "updatedByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "B2bCampaign_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "B2bCampaign_status_idx" ON "B2bCampaign"("status");
CREATE INDEX "B2bCampaign_createdAt_idx" ON "B2bCampaign"("createdAt");

CREATE TABLE "B2bCampaignRecipient" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "toEmailSnapshot" TEXT NOT NULL,
    "companyNameSnapshot" TEXT NOT NULL,
    "subjectSnapshot" TEXT NOT NULL,
    "htmlBodySnapshot" TEXT NOT NULL DEFAULT '',
    "textBodySnapshot" TEXT NOT NULL DEFAULT '',
    "templateKey" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "operationKey" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3),
    "claimedAt" TIMESTAMP(3),
    "claimToken" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "messageId" TEXT,
    "providerMessageId" TEXT,
    "errorMessage" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "B2bCampaignRecipient_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "B2bCampaignRecipient_operationKey_key" ON "B2bCampaignRecipient"("operationKey");
CREATE UNIQUE INDEX "B2bCampaignRecipient_campaignId_contactId_key" ON "B2bCampaignRecipient"("campaignId", "contactId");
CREATE INDEX "B2bCampaignRecipient_status_scheduledAt_idx" ON "B2bCampaignRecipient"("status", "scheduledAt");
CREATE INDEX "B2bCampaignRecipient_campaignId_status_idx" ON "B2bCampaignRecipient"("campaignId", "status");
CREATE INDEX "B2bCampaignRecipient_leaseUntil_idx" ON "B2bCampaignRecipient"("leaseUntil");
CREATE INDEX "B2bCampaignRecipient_contactId_createdAt_idx" ON "B2bCampaignRecipient"("contactId", "createdAt");

ALTER TABLE "B2bCampaignRecipient" ADD CONSTRAINT "B2bCampaignRecipient_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "B2bCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "B2bCampaignRecipient" ADD CONSTRAINT "B2bCampaignRecipient_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "B2bContact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "B2bMessage" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'individual';
ALTER TABLE "B2bMessage" ADD COLUMN "campaignId" TEXT;
ALTER TABLE "B2bMessage" ADD COLUMN "campaignRecipientId" TEXT;

CREATE INDEX "B2bMessage_campaignId_idx" ON "B2bMessage"("campaignId");
CREATE INDEX "B2bMessage_kind_idx" ON "B2bMessage"("kind");
