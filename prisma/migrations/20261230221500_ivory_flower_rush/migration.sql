CREATE TABLE "IvoryFlowerRush" (
  "id" TEXT NOT NULL,
  "conversationId" TEXT NOT NULL,
  "campaign" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "lastMoveAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "state" JSONB,
  "version" INTEGER NOT NULL DEFAULT 0,
  "rewardPercent" INTEGER NOT NULL DEFAULT 0,
  "rewardCode" TEXT,
  "rewardExpiresAt" TIMESTAMP(3),
  "rewardIsLive" BOOLEAN NOT NULL DEFAULT false,
  "redeemedAt" TIMESTAMP(3),
  "redeemedOrderId" TEXT,
  CONSTRAINT "IvoryFlowerRush_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IvoryFlowerRush_conversationId_campaign_key" ON "IvoryFlowerRush"("conversationId","campaign");
CREATE UNIQUE INDEX "IvoryFlowerRush_tokenHash_key" ON "IvoryFlowerRush"("tokenHash");
CREATE UNIQUE INDEX "IvoryFlowerRush_rewardCode_key" ON "IvoryFlowerRush"("rewardCode");
CREATE UNIQUE INDEX "IvoryFlowerRush_redeemedOrderId_key" ON "IvoryFlowerRush"("redeemedOrderId");
ALTER TABLE "IvoryFlowerRush" ADD CONSTRAINT "IvoryFlowerRush_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "IvoryConversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
