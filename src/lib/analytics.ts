"use client";

import { excludeAnalyticsInBrowser } from "@/lib/gtm";
import { browserConsent } from "@/lib/cookie-consent";

type AnalyticsItem = {
  item_id: string;
  item_name: string;
  price: number;
  quantity: number;
  item_variant?: string;
};

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
  }
}

function mayTrack() {
  return typeof window !== "undefined" &&
    !excludeAnalyticsInBrowser(window.location.pathname, document.cookie) &&
    browserConsent()?.analytics === true;
}

function readCookie(name: string) {
  const hit = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : "";
}

function campaignContext() {
  const params = new URLSearchParams(window.location.search);
  let stored: string | null = null;
  try { stored = sessionStorage.getItem("sf_campaign"); } catch { /* optional storage blocked */ }
  const current = {
    source: params.get("utm_source") || "",
    medium: params.get("utm_medium") || "",
    campaign: params.get("utm_campaign") || "",
  };
  if (current.source || current.medium || current.campaign) {
    try { sessionStorage.setItem("sf_campaign", JSON.stringify(current)); } catch { /* optional storage blocked */ }
    return current;
  }
  if (!stored) return current;
  try {
    return JSON.parse(stored) as typeof current;
  } catch {
    return current;
  }
}

export function trackEcommerce(
  event: string,
  ecommerce: Record<string, unknown>,
  locale?: string,
) {
  if (!mayTrack()) return false;
  const campaign = campaignContext();
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ ecommerce: null });
  window.dataLayer.push({
    event,
    locale: locale || document.documentElement.lang || "",
    city: (ecommerce.city as string | undefined) || readCookie("sf_city"),
    campaign_source: campaign.source || undefined,
    campaign_medium: campaign.medium || undefined,
    campaign_name: campaign.campaign || undefined,
    ecommerce,
  });
  return true;
}

/** A contact link opening is an intent signal, never an ecommerce purchase. */
export function trackProductContactClick(input: {
  channel: "zalo" | "whatsapp";
  slug: string;
  city: string;
  locale: string;
}) {
  if (!mayTrack()) return false;
  // GA4 attaches traffic source to the session; no message, URL, phone,
  // personal identifiers or monetary value are sent in this event.
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "product_contact_click",
    contact_channel: input.channel,
    product_slug: input.slug,
    city: input.city,
    locale: input.locale,
  });
  return true;
}

export function cartItems(
  items: Array<{
    sku?: string;
    slug: string;
    name: string;
    price: number;
    qty: number;
    size?: string;
  }>,
): AnalyticsItem[] {
  return items.map((item) => ({
    item_id: item.sku || item.slug,
    item_name: item.name,
    price: item.price,
    quantity: item.qty,
    item_variant: item.size,
  }));
}

/** Only storefront-origin orders represent online ecommerce purchases. */
export function isOnlineShopOrder(source: string | null | undefined) {
  return source === "shop";
}

export function trackPurchaseOnce(input: {
  transactionId: string;
  value: number;
  items: AnalyticsItem[];
  locale?: string;
  city?: string;
  sellerId?: string;
  storeCode?: string;
}) {
  if (!mayTrack()) return false;
  const key = `sf_purchase_${input.transactionId}`;
  try { if (localStorage.getItem(key)) return false; } catch { /* optional storage blocked */ }
  const sent = trackEcommerce(
    "purchase",
    {
      transaction_id: input.transactionId,
      currency: "VND",
      value: input.value,
      items: input.items,
      city: input.city,
      seller_id: input.sellerId,
      store_code: input.storeCode,
    },
    input.locale,
  );
  if (sent) {
    try { localStorage.setItem(key, "1"); } catch { /* GA4 transaction ID deduplicates */ }
  }
  return sent;
}
