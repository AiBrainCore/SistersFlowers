import { B2B_DEFAULT_GLOBAL_DAILY_LIMIT } from "@/lib/b2b/types";

/** Production B2B marketing send is off unless owner explicitly enables. */
export function b2bEmailSendingEnabled() {
  const raw = (process.env.B2B_EMAIL_ENABLED || "").trim().toLowerCase();
  return raw === "1" || raw === "true" || raw === "yes";
}

/**
 * Adapter: `mock` never hits SMTP (tests / local V1).
 * `smtp` uses sendMail path when B2B_EMAIL_ENABLED is on.
 */
export function b2bMailAdapter(): "mock" | "smtp" {
  const raw = (process.env.B2B_MAIL_ADAPTER || "").trim().toLowerCase();
  if (raw === "smtp") return "smtp";
  if (raw === "mock") return "mock";
  // Safe default for V1: mock unless explicitly smtp + enabled.
  if (b2bEmailSendingEnabled() && process.env.NODE_ENV === "production") {
    return "smtp";
  }
  return "mock";
}

export const B2B_FROM_EMAIL = "info@sistersflowers.vn";
export const B2B_REPLY_TO_EMAIL = "info@sistersflowers.vn";

/** Global daily send budget across all campaigns (Asia/Ho_Chi_Minh day). */
export function b2bGlobalDailyLimit() {
  const raw = Number(process.env.B2B_GLOBAL_DAILY_LIMIT || "");
  if (Number.isFinite(raw) && raw >= 1) return Math.floor(raw);
  return B2B_DEFAULT_GLOBAL_DAILY_LIMIT;
}
