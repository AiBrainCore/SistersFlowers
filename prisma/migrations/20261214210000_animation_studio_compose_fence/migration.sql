-- Fence token so a stale compose worker cannot renew or keep a lock it no longer holds.
ALTER TABLE "AnimComposeLock" ADD COLUMN "fence" INTEGER NOT NULL DEFAULT 0;
