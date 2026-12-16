/** Primary business segment — extensible without redesign. */
export const B2B_SEGMENTS = [
  "hotel",
  "resort",
  "apartment",
  "restaurant",
  "cafe",
  "corporate",
  "event_wedding",
  "retailer",
  "floristry",
  "manufacturing_3d",
  "other",
] as const;
export type B2bSegment = (typeof B2B_SEGMENTS)[number];

/** Commercial interests — multiple per contact. */
export const B2B_INTERESTS = [
  "flowers",
  "recurring_supply",
  "welcome_cards",
  "corporate_gifts",
  "print_3d",
  "events",
  "other",
] as const;
export type B2bInterestKey = (typeof B2B_INTERESTS)[number];

export const B2B_STAGES = [
  "new",
  "contacted",
  "talking",
  "customer",
  "archived",
] as const;
export type B2bStage = (typeof B2B_STAGES)[number];

export const B2B_CONSENT_STATUSES = ["UNKNOWN", "GRANTED", "REVOKED"] as const;
export type B2bConsentStatus = (typeof B2B_CONSENT_STATUSES)[number];

export const B2B_MESSAGE_STATUSES = [
  "DRAFT",
  "SENDING",
  "ACCEPTED",
  "FAILED",
  "UNKNOWN",
  "BLOCKED",
  "TESTED",
] as const;
export type B2bMessageStatus = (typeof B2B_MESSAGE_STATUSES)[number];

export const B2B_SOURCE_TYPES = ["manual", "csv", "website", "other"] as const;
export type B2bSourceType = (typeof B2B_SOURCE_TYPES)[number];

export const B2B_CAMPAIGN_STATUSES = [
  "draft",
  "pending_approval",
  "approved",
  "running",
  "paused",
  "cancelled",
  "completed",
] as const;
export type B2bCampaignStatus = (typeof B2B_CAMPAIGN_STATUSES)[number];

export const B2B_RECIPIENT_STATUSES = [
  "pending",
  "queued",
  "claimed",
  "sending",
  "accepted",
  "failed",
  "unknown",
  "blocked",
  "cancelled",
  "tested",
] as const;
export type B2bRecipientStatus = (typeof B2B_RECIPIENT_STATUSES)[number];

export const HOTEL_INTRO_TEMPLATE_KEY = "hotel-intro-vi";
export const HOTEL_INTRO_TEMPLATE_VERSION = 1;

export const B2B_CSV_MAX_BYTES = 2 * 1024 * 1024;
export const B2B_CSV_MAX_ROWS = 2000;

export const B2B_DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh";
/** Default gap between campaign sends (seconds). */
export const B2B_DEFAULT_INTERVAL_SECONDS = 120;
/**
 * Production minimum interval. Do not lower for tests — use injectable clock instead.
 * Justification: reduces burst reputation risk on shared SMTP; keeps human-reviewable pace.
 */
export const B2B_MIN_INTERVAL_SECONDS = 30;
export const B2B_DEFAULT_DAILY_LIMIT = 40;
/** Soft global cap across all running campaigns per Saigon calendar day. */
export const B2B_DEFAULT_GLOBAL_DAILY_LIMIT = 80;
export const B2B_QUEUE_LEASE_MS = 5 * 60 * 1000;

export function isB2bSegment(value: string): value is B2bSegment {
  return (B2B_SEGMENTS as readonly string[]).includes(value);
}

export function isB2bStage(value: string): value is B2bStage {
  return (B2B_STAGES as readonly string[]).includes(value);
}

export function isB2bSourceType(value: string): value is B2bSourceType {
  return (B2B_SOURCE_TYPES as readonly string[]).includes(value);
}

export function isB2bConsentStatus(value: string): value is B2bConsentStatus {
  return (B2B_CONSENT_STATUSES as readonly string[]).includes(value);
}

export function isB2bInterestKey(value: string): value is B2bInterestKey {
  return (B2B_INTERESTS as readonly string[]).includes(value);
}
