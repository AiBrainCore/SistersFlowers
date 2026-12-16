export const B2B_SEGMENTS = [
  "hotel",
  "apartment",
  "restaurant",
  "cafe",
  "other",
] as const;
export type B2bSegment = (typeof B2B_SEGMENTS)[number];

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

export const HOTEL_INTRO_TEMPLATE_KEY = "hotel-intro-vi";
export const HOTEL_INTRO_TEMPLATE_VERSION = 1;

export const B2B_CSV_MAX_BYTES = 2 * 1024 * 1024;
export const B2B_CSV_MAX_ROWS = 2000;
