/** Preserve checkout fields handed off by earlier sessions of the retired assistant. */
const CHECKOUT_HINTS_STORAGE_KEY = "sf-shop-bot-checkout-hints";

export type CheckoutHints = {
  hotelName?: string;
  recipientName?: string;
  notes?: string;
};

export function readCheckoutHints(): CheckoutHints | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_HINTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const value = parsed as Record<string, unknown>;
    const hints: CheckoutHints = {};
    if (typeof value.hotelName === "string") hints.hotelName = value.hotelName;
    if (typeof value.recipientName === "string") hints.recipientName = value.recipientName;
    if (typeof value.notes === "string") hints.notes = value.notes;
    return hints;
  } catch {
    return null;
  }
}

export function clearCheckoutHints() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CHECKOUT_HINTS_STORAGE_KEY);
  } catch {
    // Storage may be disabled; checkout remains available.
  }
}
