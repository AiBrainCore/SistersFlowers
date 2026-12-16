import { sanitizeEmailAddress } from "@/lib/mail/validate";

/**
 * Normalize B2B emails: trim + lowercase only.
 * Do not strip `+` tags or dots in the local part.
 */
export function normalizeB2bEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  return sanitizeEmailAddress(trimmed);
}

export function isHttpUrl(raw: string | null | undefined): boolean {
  const value = String(raw || "").trim();
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
