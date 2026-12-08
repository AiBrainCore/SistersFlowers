-- Append-only staff action log (create / edit / cancel / status / delete)
CREATE TABLE IF NOT EXISTS "StaffAuditLog" (
    "id" TEXT NOT NULL,
    "staffId" TEXT,
    "staffEmail" TEXT,
    "staffName" TEXT,
    "role" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT NOT NULL,
    "meta" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "StaffAuditLog_entityType_entityId_createdAt_idx"
  ON "StaffAuditLog"("entityType", "entityId", "createdAt");
CREATE INDEX IF NOT EXISTS "StaffAuditLog_staffId_createdAt_idx"
  ON "StaffAuditLog"("staffId", "createdAt");
CREATE INDEX IF NOT EXISTS "StaffAuditLog_createdAt_idx"
  ON "StaffAuditLog"("createdAt");
