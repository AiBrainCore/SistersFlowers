export const MAX_CATALOG_ATTEMPTS = 3;

const RETRY_DELAYS_MS = [15 * 60 * 1000, 60 * 60 * 1000];

/** Longer than the worst case of one product run. */
export const CATALOG_LEASE_MS = 10 * 60 * 1000;

/** Prefix stored in `aiError` once a product has used every attempt. */
export const EXHAUSTED_PREFIX = `[attempt ${MAX_CATALOG_ATTEMPTS}/${MAX_CATALOG_ATTEMPTS}]`;

export function failedAttempts(aiError: string | null | undefined) {
  const match = /^\[attempt (\d+)\/\d+\]/.exec(aiError || "");
  return match ? Number(match[1]) : 0;
}

export function formatAttemptError(attempt: number, message: string) {
  const n = Math.min(attempt, MAX_CATALOG_ATTEMPTS);
  return `[attempt ${n}/${MAX_CATALOG_ATTEMPTS}] ${message}`.slice(0, 500);
}

export function retryDelayMs(attempts: number) {
  return RETRY_DELAYS_MS[Math.min(Math.max(attempts, 1), RETRY_DELAYS_MS.length) - 1];
}

export function retryReady(
  product: { aiStatus: string; aiError?: string | null; aiProcessedAt: Date | null },
  now = Date.now(),
) {
  if (product.aiStatus !== "error" && product.aiStatus !== "processing") return true;
  const attempts = failedAttempts(product.aiError);
  if (attempts >= MAX_CATALOG_ATTEMPTS) return false;
  if (!product.aiProcessedAt) return true;
  return now - product.aiProcessedAt.getTime() >= retryDelayMs(attempts);
}
