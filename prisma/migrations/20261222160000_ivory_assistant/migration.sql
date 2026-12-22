-- Ivory assistant threads. Server access stays on the Prisma role.
-- RLS is enabled with no anon/authenticated policies so the Data API cannot read chats.
CREATE TABLE IF NOT EXISTS "IvoryConversation" (
    "id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "externalUserId" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'vi',
    "citySlug" TEXT,
    "status" TEXT NOT NULL DEFAULT 'bot',
    "assignedStaffId" TEXT,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IvoryConversation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "IvoryConversation_channel_check" CHECK ("channel" IN ('web', 'messenger', 'instagram', 'whatsapp', 'zalo')),
    CONSTRAINT "IvoryConversation_status_check" CHECK ("status" IN ('bot', 'waiting_staff', 'staff', 'closed')),
    CONSTRAINT "IvoryConversation_city_check" CHECK ("citySlug" IS NULL OR "citySlug" IN ('danang', 'dalat'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "IvoryConversation_channel_externalUserId_key"
  ON "IvoryConversation"("channel", "externalUserId");

CREATE INDEX IF NOT EXISTS "IvoryConversation_status_lastMessageAt_idx"
  ON "IvoryConversation"("status", "lastMessageAt");

CREATE INDEX IF NOT EXISTS "IvoryConversation_citySlug_lastMessageAt_idx"
  ON "IvoryConversation"("citySlug", "lastMessageAt");

CREATE TABLE IF NOT EXISTS "IvoryMessage" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "staffId" TEXT,
    "externalId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IvoryMessage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "IvoryMessage_role_check" CHECK ("role" IN ('customer', 'assistant', 'staff', 'system'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "IvoryMessage_conversationId_externalId_key"
  ON "IvoryMessage"("conversationId", "externalId");

CREATE INDEX IF NOT EXISTS "IvoryMessage_conversationId_createdAt_idx"
  ON "IvoryMessage"("conversationId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "IvoryMessage"
    ADD CONSTRAINT "IvoryMessage_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "IvoryConversation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "IvoryConversation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "IvoryMessage" ENABLE ROW LEVEL SECURITY;
