-- Staff / admin accounts with hierarchical roles + city scope
CREATE TABLE IF NOT EXISTS "StaffUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'florist',
    "cityScope" TEXT NOT NULL DEFAULT 'danang',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffUser_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StaffUser_email_key" ON "StaffUser"("email");
CREATE INDEX IF NOT EXISTS "StaffUser_role_active_idx" ON "StaffUser"("role", "active");
CREATE INDEX IF NOT EXISTS "StaffUser_cityScope_active_idx" ON "StaffUser"("cityScope", "active");
