/** Public IndexNow ownership key. Protocol keys are public domain proofs. */
export const INDEXNOW_DEFAULT_KEY = "c4ba2b85967e444a8f233eb3b3e2057b";
export const INDEXNOW_HOST = "sistersflowers.vn";
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
export const INDEXNOW_BATCH_SIZE = 100;
export const INDEXNOW_MAX_ATTEMPTS = 5;
export const INDEXNOW_TIMEOUT_MS = 8000;

export function indexNowKey() {
  return process.env.INDEXNOW_KEY?.trim() || INDEXNOW_DEFAULT_KEY;
}

export function indexNowKeyLocation() {
  return `https://${INDEXNOW_HOST}/${indexNowKey()}.txt`;
}

/**
 * Production sending is on after owner approval.
 * Set INDEXNOW_ENABLED=0 to turn it off. Outside production it stays off
 * unless INDEXNOW_ENABLED=1.
 */
export function indexNowEnabled() {
  if (process.env.INDEXNOW_ENABLED === "0") return false;
  if (process.env.INDEXNOW_ENABLED === "1") return true;
  return process.env.NODE_ENV === "production";
}

export function indexNowCanSend() {
  if (!indexNowEnabled()) return false;
  if (process.env.NODE_ENV === "production") return true;
  return process.env.INDEXNOW_ALLOW_NON_PRODUCTION === "1";
}
