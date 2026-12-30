import { createHash, createHmac, timingSafeEqual } from "node:crypto";

function env(name: string) {
  return process.env[name]?.trim() || "";
}

export function ivoryChannelStatus() {
  return {
    messenger: metaMessengerEnabled(),
    // The Da Nang Page token must never be used for Instagram.
    instagram: false,
    whatsapp: Boolean(
      env("IVORY_WHATSAPP_VERIFY_TOKEN") &&
        env("IVORY_WHATSAPP_APP_SECRET") &&
        env("IVORY_WHATSAPP_TOKEN") &&
        env("IVORY_WHATSAPP_PHONE_ID"),
    ),
    zalo: Boolean(
      env("IVORY_ZALO_APP_ID") &&
        env("IVORY_ZALO_OA_SECRET") &&
        env("IVORY_ZALO_OA_ACCESS_TOKEN"),
    ),
  };
}

export function safeEqual(left: string, right: string) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Meta signs the raw body with the app secret: X-Hub-Signature-256: sha256=... */
export function verifyMetaSignature(rawBody: string, header: string | null, secret: string) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return safeEqual(expected, header.slice("sha256=".length));
}

export function verifyMetaChallenge(input: {
  mode: string | null;
  token: string | null;
  challenge: string | null;
  expectedToken: string;
}) {
  if (!input.expectedToken) return null;
  if (input.mode !== "subscribe") return null;
  if (!input.token || !safeEqual(input.token, input.expectedToken)) return null;
  return input.challenge || "";
}

/**
 * Zalo OA webhook MAC from the OA docs used by current integrations:
 * sha256(appId + rawBody + timestamp + oaSecret), sent as mac=<hex>.
 * Live OA connection still needs the studio secret and a check against Zalo.
 */
export function verifyZaloSignature(input: {
  rawBody: string;
  signature: string | null;
  appId: string;
  secret: string;
  timestamp: string;
}) {
  if (!input.appId || !input.secret || !input.signature) return false;
  const received = input.signature.replace(/^mac=/i, "").trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(received)) return false;
  const expected = createHash("sha256")
    .update(input.appId)
    .update(input.rawBody)
    .update(input.timestamp)
    .update(input.secret)
    .digest("hex");
  return safeEqual(expected, received);
}

/** Deliberate opt-in after review. GET verification works while outbound and inbound are disabled. */
export function metaMessengerEnabled() {
  return env("IVORY_META_MESSENGER_ENABLED") === "true" && Boolean(
    metaVerifyToken() && metaAppSecret() && metaPageToken()
  );
}

export function metaVerifyToken() {
  return env("IVORY_META_VERIFY_TOKEN");
}
export function metaAppSecret() {
  return env("IVORY_META_APP_SECRET");
}
export function metaPageToken() {
  return env("IVORY_META_PAGE_TOKEN");
}
export function whatsappVerifyToken() {
  return env("IVORY_WHATSAPP_VERIFY_TOKEN");
}
export function whatsappAppSecret() {
  return env("IVORY_WHATSAPP_APP_SECRET");
}
export function whatsappToken() {
  return env("IVORY_WHATSAPP_TOKEN");
}
export function whatsappPhoneId() {
  return env("IVORY_WHATSAPP_PHONE_ID");
}
export function zaloAppId() {
  return env("IVORY_ZALO_APP_ID");
}
export function zaloOaSecret() {
  return env("IVORY_ZALO_OA_SECRET");
}
export function zaloOaAccessToken() {
  return env("IVORY_ZALO_OA_ACCESS_TOKEN");
}
