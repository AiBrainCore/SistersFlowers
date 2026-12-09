-- Staff preference for Web Push alert language (vi | en)
ALTER TABLE "StaffUser" ADD COLUMN IF NOT EXISTS "notifyLocale" TEXT NOT NULL DEFAULT 'vi';
