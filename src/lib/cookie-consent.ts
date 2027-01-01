/** Versioned, first-party record of explicit privacy choices. No user ID or tracker. */
export const CONSENT_COOKIE = "sf_cookie_consent";
export const CONSENT_VERSION = "v1";
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
export const CONSENT_EVENT = "sf:cookie-consent";
export const CONSENT_PREFERENCES_EVENT = "sf:cookie-preferences";

export type ConsentChoices = { analytics: boolean; advertising: boolean };
export type ConsentReceipt = ConsentChoices & { chosenAt: number };
export const OPTIONAL_DENIED: ConsentChoices = { analytics: false, advertising: false };

export function encodeConsent(choices: ConsentChoices, now = Date.now()): string {
  return `${CONSENT_VERSION}.${choices.analytics ? 1 : 0}.${choices.advertising ? 1 : 0}.${Math.floor(now / 1000)}`;
}

export function readConsent(cookieHeader: string, now = Date.now()): ConsentReceipt | null {
  const part = cookieHeader.split(";").map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(CONSENT_COOKIE + "="));
  const match = part?.slice(CONSENT_COOKIE.length + 1).match(/^v1\.([01])\.([01])\.(\d{1,12})$/);
  if (!match) return null;
  const chosenAt = Number(match[3]) * 1000;
  if (!Number.isSafeInteger(chosenAt) || chosenAt > now + 60_000 ||
      now - chosenAt >= CONSENT_MAX_AGE * 1000) return null;
  return { analytics: match[1] === "1", advertising: match[2] === "1", chosenAt };
}

export function browserConsent(): ConsentReceipt | null {
  if (typeof document === "undefined") return null;
  try { return readConsent(document.cookie); } catch { return null; }
}

export function googleConsent(choices: ConsentChoices) {
  const analytics = choices.analytics ? "granted" : "denied";
  const advertising = choices.advertising ? "granted" : "denied";
  return {
    analytics_storage: analytics,
    ad_storage: advertising,
    ad_user_data: advertising,
    ad_personalization: advertising,
  } as const;
}

/** No marketing cookies or client campaign records survive withdrawal when accessible. */
export function clearOptionalStorage(previous: ConsentChoices, next: ConsentChoices) {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const analyticsRevoked = previous.analytics && !next.analytics;
  const adsRevoked = previous.advertising && !next.advertising;
  if (!analyticsRevoked && !adsRevoked) return;
  const hostname = window.location.hostname;
  for (const part of document.cookie.split(";")) {
    const name = part.trim().split("=")[0];
    const measurement = /^(_ga(?:_|$)|_gid$|_gat(?:_|$))/.test(name);
    const ads = /^(_gcl_|_gac_|_fbp$|_fbc$)/.test(name);
    if ((analyticsRevoked && measurement) || (adsRevoked && ads)) {
      for (const domain of ["", hostname, ".sistersflowers.vn"]) {
        if (domain === ".sistersflowers.vn" && !/(^|\.)sistersflowers\.vn$/.test(hostname)) continue;
        document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax${domain ? "; domain=" + domain : ""}`;
      }
    }
  }
  if (analyticsRevoked) {
    try { sessionStorage.removeItem("sf_campaign"); } catch { /* storage disabled */ }
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key?.startsWith("sf_purchase_")) localStorage.removeItem(key);
      }
    } catch { /* storage disabled */ }
  }
}

/** Persist first; trackers only read a valid receipt. If cookies are blocked, fail closed. */
export function saveConsent(choices: ConsentChoices): ConsentReceipt | null {
  const receipt = browserConsent();
  const previous = receipt ?? { analytics: true, advertising: true }; // clear legacy optional cookies on first rejection
  try { document.cookie = `${CONSENT_COOKIE}=${encodeConsent(choices)}; Max-Age=${CONSENT_MAX_AGE}; Path=/; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`; } catch { return null; }
  const saved = browserConsent();
  const applied = saved ?? OPTIONAL_DENIED;
  clearOptionalStorage(previous, applied);
  window.dispatchEvent(new Event(CONSENT_EVENT));
  // A loaded third-party library cannot reliably be unloaded from a document.
  // Never reload on a first choice; only on withdrawing previously allowed use.
  if (receipt && ((receipt.analytics && !applied.analytics) ||
      (receipt.advertising && !applied.advertising))) window.location.reload();
  return saved;
}
