-- Structured Ivory catalog cards. Body stays the readable text for staff and social channels.
ALTER TABLE "IvoryMessage" ADD COLUMN IF NOT EXISTS "payload" JSONB;
