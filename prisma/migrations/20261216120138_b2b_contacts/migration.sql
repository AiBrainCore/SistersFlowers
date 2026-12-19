-- B2B outreach contact book (isolated from Customer / User).

CREATE TABLE "B2bContact" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "emailNormalized" TEXT NOT NULL,
    "contactName" TEXT NOT NULL DEFAULT '',
    "department" TEXT NOT NULL DEFAULT '',
    "segment" TEXT NOT NULL DEFAULT 'other',
    "citySlug" TEXT NOT NULL DEFAULT '',
    "sourceType" TEXT NOT NULL DEFAULT 'manual',
    "sourceUrl" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "stage" TEXT NOT NULL DEFAULT 'new',
    "consentStatus" TEXT NOT NULL DEFAULT 'UNKNOWN',
    "firstScreening" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdByStaffId" TEXT,
    "updatedByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "B2bContact_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "B2bContact_emailNormalized_key" ON "B2bContact"("emailNormalized");
CREATE INDEX "B2bContact_stage_idx" ON "B2bContact"("stage");
CREATE INDEX "B2bContact_citySlug_idx" ON "B2bContact"("citySlug");
CREATE INDEX "B2bContact_segment_idx" ON "B2bContact"("segment");
CREATE INDEX "B2bContact_consentStatus_idx" ON "B2bContact"("consentStatus");
CREATE INDEX "B2bContact_companyName_idx" ON "B2bContact"("companyName");
CREATE INDEX "B2bContact_createdAt_idx" ON "B2bContact"("createdAt");

CREATE TABLE "B2bConsentEvent" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT '',
    "evidence" TEXT NOT NULL DEFAULT '',
    "markedByStaffId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "B2bConsentEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "B2bConsentEvent_contactId_createdAt_idx" ON "B2bConsentEvent"("contactId", "createdAt");

ALTER TABLE "B2bConsentEvent" ADD CONSTRAINT "B2bConsentEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "B2bContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "B2bMessage" (
    "id" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "toEmail" TEXT NOT NULL,
    "fromEmail" TEXT NOT NULL,
    "replyToEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "htmlBody" TEXT NOT NULL,
    "textBody" TEXT NOT NULL,
    "templateKey" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "operationKey" TEXT NOT NULL,
    "previewFingerprint" TEXT NOT NULL DEFAULT '',
    "providerMessageId" TEXT,
    "errorMessage" TEXT,
    "authorStaffId" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "repliedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "B2bMessage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "B2bMessage_operationKey_key" ON "B2bMessage"("operationKey");
CREATE INDEX "B2bMessage_contactId_createdAt_idx" ON "B2bMessage"("contactId", "createdAt");
CREATE INDEX "B2bMessage_status_idx" ON "B2bMessage"("status");
CREATE INDEX "B2bMessage_sentAt_idx" ON "B2bMessage"("sentAt");

ALTER TABLE "B2bMessage" ADD CONSTRAINT "B2bMessage_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "B2bContact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
