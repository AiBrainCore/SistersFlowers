import { createHmac, timingSafeEqual } from "node:crypto";

export type DeliveryQuotePayload = {
  citySlug: string;
  address: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  feeVnd: number;
  subtotalVnd: number;
  pricingVersion: number;
  vehicle: string;
  exp: number;
};

function quoteSecret() {
  return (
    process.env.DELIVERY_QUOTE_SECRET?.trim() ||
    process.env.CUSTOMER_SESSION_SECRET?.trim() ||
    process.env.ADMIN_SECRET?.trim() ||
    ""
  );
}

function sign(body: string) {
  const secret = quoteSecret();
  if (!secret) throw new Error("quote_secret_missing");
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function signDeliveryQuote(payload: DeliveryQuotePayload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readDeliveryQuote(token: string | null | undefined) {
  if (!token || !token.includes(".")) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = sign(body);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8"),
    ) as DeliveryQuotePayload;
    if (!payload || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}
