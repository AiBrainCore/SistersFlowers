"use client";

import { useEffect, useRef } from "react";
import {
  cartItems,
  isOnlineShopOrder,
  trackEcommerce,
  trackPurchaseOnce,
} from "@/lib/analytics";

export function ViewItemTracker({
  locale,
  item,
}: {
  locale: string;
  item: { sku?: string; slug: string; name: string; price: number };
}) {
  const sent = useRef("");
  useEffect(() => {
    const key = `${item.sku || item.slug}:${item.price}:${locale}`;
    if (sent.current === key) return;
    sent.current = key;
    trackEcommerce(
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
    );
  }, [item.name, item.price, item.sku, item.slug, locale]);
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
  const began = useRef(false);
  const shippingKey = useRef("");
  const paymentKey = useRef("");
  const itemKey = items
    .map((item) => `${item.sku || item.slug}:${item.qty}:${item.price}`)
    .join("|");

  useEffect(() => {
    if (!items.length || began.current) return;
    began.current = true;
    trackEcommerce(
      "begin_checkout",
      { currency: "VND", value, items: cartItems(items) },
      locale,
    );
  }, [itemKey, items, locale, value]);

  useEffect(() => {
    if (!shippingReady || !items.length) return;
    const key = `${fulfillment}:${value}:${itemKey}`;
    if (shippingKey.current === key) return;
    shippingKey.current = key;
    trackEcommerce(
      "add_shipping_info",
      {
        currency: "VND",
        value,
        shipping_tier: fulfillment,
        items: cartItems(items),
      },
      locale,
    );
  }, [fulfillment, itemKey, items, locale, shippingReady, value]);

  useEffect(() => {
    if (!paymentMethod || !items.length) return;
    const key = `${paymentMethod}:${value}:${itemKey}`;
    if (paymentKey.current === key) return;
    paymentKey.current = key;
    trackEcommerce(
      "add_payment_info",
      {
        currency: "VND",
        value,
        payment_type: paymentMethod,
        items: cartItems(items),
      },
      locale,
    );
  }, [itemKey, items, locale, paymentMethod, value]);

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
  }, [city, itemKey, items, locale, paid, sellerId, source, transactionId, value]);
  return null;
}
