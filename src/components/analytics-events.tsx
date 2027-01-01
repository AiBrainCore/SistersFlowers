"use client";

import { useEffect, useRef, useState } from "react";
import {
  cartItems,
  isOnlineShopOrder,
  trackEcommerce,
  trackPurchaseOnce,
} from "@/lib/analytics";
import { CONSENT_EVENT } from "@/lib/cookie-consent";

/** No pre-consent history is replayed; only the page/current checkout state is eligible. */
function useConsentRevision() {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const change = () => setRevision((value) => value + 1);
    window.addEventListener(CONSENT_EVENT, change);
    return () => window.removeEventListener(CONSENT_EVENT, change);
  }, []);
  return revision;
}

export function ViewItemTracker({
  locale,
  item,
}: {
  locale: string;
  item: { sku?: string; slug: string; name: string; price: number };
}) {
  const sent = useRef("");
  const consentRevision = useConsentRevision();
  useEffect(() => {
    const key = `${item.sku || item.slug}:${item.price}:${locale}`;
    if (sent.current === key) return;
    if (trackEcommerce(
      "view_item",
      {
        currency: "VND",
        value: item.price,
        items: [
          {
            item_id: item.sku || item.slug,
            item_name: item.name,
            price: item.price,
            quantity: 1,
          },
        ],
      },
      locale,
    )) sent.current = key;
  }, [item.name, item.price, item.sku, item.slug, locale, consentRevision]);
  return null;
}

export function CheckoutTracker({
  locale,
  value,
  items,
  fulfillment,
  paymentMethod,
  shippingReady,
}: {
  locale: string;
  value: number;
  items: Array<{
    sku?: string;
    slug: string;
    name: string;
    price: number;
    qty: number;
    size?: string;
  }>;
  fulfillment: string;
  paymentMethod: string;
  shippingReady: boolean;
}) {
  const consentRevision = useConsentRevision();
  const began = useRef(false);
  const shippingKey = useRef("");
  const paymentKey = useRef("");
  const itemKey = items
    .map((item) => `${item.sku || item.slug}:${item.qty}:${item.price}`)
    .join("|");

  useEffect(() => {
    if (!items.length || began.current) return;
    if (trackEcommerce(
      "begin_checkout",
      { currency: "VND", value, items: cartItems(items) },
      locale,
    )) began.current = true;
  }, [itemKey, items, locale, value, consentRevision]);

  useEffect(() => {
    if (!shippingReady || !items.length) return;
    const key = `${fulfillment}:${value}:${itemKey}`;
    if (shippingKey.current === key) return;
    if (trackEcommerce(
      "add_shipping_info",
      {
        currency: "VND",
        value,
        shipping_tier: fulfillment,
        items: cartItems(items),
      },
      locale,
    )) shippingKey.current = key;
  }, [fulfillment, itemKey, items, locale, shippingReady, value, consentRevision]);

  useEffect(() => {
    if (!paymentMethod || !items.length) return;
    const key = `${paymentMethod}:${value}:${itemKey}`;
    if (paymentKey.current === key) return;
    if (trackEcommerce(
      "add_payment_info",
      {
        currency: "VND",
        value,
        payment_type: paymentMethod,
        items: cartItems(items),
      },
      locale,
    )) paymentKey.current = key;
  }, [itemKey, items, locale, paymentMethod, value, consentRevision]);

  return null;
}

export function PurchaseTracker({
  paid,
  source,
  locale,
  city,
  sellerId,
  transactionId,
  value,
  items,
}: {
  paid: boolean;
  source: string;
  locale: string;
  city?: string;
  sellerId?: string;
  transactionId: string;
  value: number;
  items: Array<{
    sku?: string;
    slug: string;
    name: string;
    price: number;
    qty: number;
    size?: string;
  }>;
}) {
  const consentRevision = useConsentRevision();
  const itemKey = items
    .map((item) => `${item.sku || item.slug}:${item.qty}:${item.price}`)
    .join("|");
  useEffect(() => {
    if (!paid || !isOnlineShopOrder(source) || !transactionId) return;
    trackPurchaseOnce({
      transactionId,
      value,
      locale,
      city,
      sellerId,
      storeCode: city === "dalat" ? "SF-DALAT" : city === "danang" ? "SF-DANANG" : undefined,
      items: cartItems(items),
    });
  }, [city, itemKey, items, locale, paid, sellerId, source, transactionId, value, consentRevision]);
  return null;
}
