"use client";

import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatVnd } from "@/data/products";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/context/cart-context";
import { useLocation } from "@/context/location-context";
import { checkoutHref } from "@/lib/checkout-context";
import { DeliveryCityBar } from "@/components/delivery-city-bar";
export function CartDrawer({
  locale,
  dictionary,
}: {
  locale: Locale;
  dictionary: Dictionary;
}) {
  const { items, open, setOpen, remove, setQty, subtotal } = useCart();
  const { activeCity, pending } = useLocation();
  const viewedCart = useRef(false);
  useEffect(() => {
    if (!open) {
      viewedCart.current = false;
      return;
    }
    if (!items.length || viewedCart.current) return;
    viewedCart.current = true;
    void import("@/lib/analytics").then(({ cartItems, trackEcommerce }) => {
      trackEcommerce(
        "view_cart",
        { currency: "VND", value: subtotal, items: cartItems(items) },
        locale,
      );
    });
  }, [open, items, subtotal, locale]);
  const [v2Policy, setV2Policy] = useState<{
    enabled: boolean;
    freeDeliveryThresholdVnd: number;
    freeDeliveryDistanceMeters: number;
  } | null>(null);

  useEffect(() => {
    fetch("/api/delivery/policy")
      .then((res) => res.json())
      .then((data) => setV2Policy(data))
      .catch(() => setV2Policy(null));
  }, []);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-forest/30"
        onClick={() => setOpen(false)}
      />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-paper shadow-2xl">
        <div className="flex items-center justify-between border-b border-forest/10 px-6 py-5">
          <h2 className="serif text-2xl">{dictionary.cart.title}</h2>
          <button
            type="button"
            className="text-[11px] tracking-[0.18em] uppercase"
            onClick={() => setOpen(false)}
          >
            Close
          </button>
        </div>
        <div className="border-b border-forest/10 px-6 py-3">
          <DeliveryCityBar locale={locale} dictionary={dictionary} />
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {items.length === 0 ? (
            <div className="text-sm leading-7 text-moss">
              <p>{dictionary.cart.empty}</p>
              <Link
                href={`/${locale}/shop`}
                onClick={() => setOpen(false)}
                className="mt-4 inline-block border-b border-rose pb-0.5"
              >
                {dictionary.cart.emptyCta}
              </Link>
            </div>
          ) : (
            <ul className="space-y-5">
              {items.map((item) => {
                const isAddon = item.type === "addon";
                const maxQty = isAddon ? 99 : 5;
                return (
                  <li
                    key={item.key}
                    className="flex gap-3 border-b border-forest/8 pb-5 last:border-0 last:pb-0"
                  >
                    <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-sm bg-cream">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          fill
                          className="object-cover"
                          sizes="64px"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] tracking-[0.14em] text-moss uppercase">
                        {item.type === "addon"
                          ? item.addonKind === "partner"
                            ? dictionary.cart.partnerLabel
                            : dictionary.cart.addonLabel
                          : dictionary.cart.bouquetLabel}
                      </p>
                      <p className="serif text-lg leading-tight">{item.name}</p>
                      {item.sku ? (
                        <p className="mt-0.5 text-[11px] tracking-[0.06em] text-moss tabular-nums">
                          SKU {item.sku}
                        </p>
                      ) : null}
                      {item.partnerName ? (
                        <p className="mt-1 text-[10px] tracking-[0.1em] text-rose uppercase">
                          {item.partnerName}
                        </p>
                      ) : null}
                      {item.note ? (
                        <p className="mt-1 text-xs text-moss italic">
                          “{item.note}”
                        </p>
                      ) : null}
                      <p className="mt-1 text-sm text-forest">
                        {formatVnd(item.price * item.qty, locale)}
                        {item.qty > 1 ? (
                          <span className="ml-1 text-xs text-moss">
                            ({formatVnd(item.price, locale)} × {item.qty})
                          </span>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-forest/20 text-base"
                          onClick={() => setQty(item.key, item.qty - 1)}
                          aria-label="Decrease"
                        >
                          −
                        </button>
                        <span
                          className="min-w-6 text-center text-sm tabular-nums"
                          aria-label={dictionary.cart.qtyLabel}
                        >
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-forest/20 text-base disabled:opacity-40"
                          onClick={() =>
                            setQty(item.key, Math.min(maxQty, item.qty + 1))
                          }
                          disabled={item.qty >= maxQty}
                          aria-label="Increase"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        className="text-[11px] tracking-[0.12em] text-rose uppercase"
                        onClick={() => remove(item.key)}
                      >
                        {dictionary.cart.remove}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="border-t border-forest/10 px-6 py-5">
          <div className="flex items-center justify-between text-sm">
            <span>{dictionary.cart.total}</span>
            <span className="serif text-xl">{formatVnd(subtotal, locale)}</span>
          </div>
          {items.length > 0 && v2Policy?.enabled ? (
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-moss">
                <span>
                  {dictionary.cart.freeDeliveryProgress
                    .replace("{current}", formatVnd(subtotal, locale))
                    .replace(
                      "{threshold}",
                      formatVnd(v2Policy.freeDeliveryThresholdVnd, locale),
                    )}
                </span>
                <span>
                  {Math.min(
                    100,
                    Math.round(
                      (subtotal / v2Policy.freeDeliveryThresholdVnd) * 100,
                    ),
                  )}
                  %
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-forest/10">
                <div
                  className="h-full bg-citrus"
                  style={{
                    width: `${Math.min(100, Math.round((subtotal / v2Policy.freeDeliveryThresholdVnd) * 100))}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs leading-6 text-forest">
                {subtotal < v2Policy.freeDeliveryThresholdVnd
                  ? dictionary.cart.freeDeliveryAway
                      .replace("{amount}", formatVnd(v2Policy.freeDeliveryThresholdVnd - subtotal, locale))
                      .replace("{km}", String(v2Policy.freeDeliveryDistanceMeters / 1000))
                  : dictionary.cart.freeDeliveryFar.replace(
                      "{km}",
                      String(v2Policy.freeDeliveryDistanceMeters / 1000),
                    )}
              </p>
            </div>
          ) : items.length > 0 ? (
            <p className="mt-3 text-xs leading-6 text-moss">
              {dictionary.cart.note}
            </p>
          ) : null}
          {items.length > 0 ? (
            <Link
              href={checkoutHref(locale, activeCity.slug)}
              prefetch={false}
              aria-disabled={pending}
              onClick={(event) => {
                if (pending) { event.preventDefault(); return; }
                setOpen(false);
              }}
              className="mt-4 block rounded-full bg-forest px-4 py-3 text-center text-[11px] tracking-[0.16em] text-ivory uppercase"
            >
              {dictionary.cart.checkout}
            </Link>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
