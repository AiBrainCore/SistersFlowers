"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Product } from "@/data/products";
import { formatVnd } from "@/data/products";
import type { AddonPublic } from "@/lib/addons";
import {
  addonDisplayDescription,
  addonDisplayName,
  addonDisplayPartnerName,
} from "@/lib/addon-locales";
import { useCart } from "@/context/cart-context";
import { SalePrice } from "@/components/sale-price";
import type { ContactSettings } from "@/lib/product-contact-settings";
import { ProductContact } from "@/components/product-contact";
import { productContactMessage } from "@/lib/product-contact";
import { pickLocaleText } from "@/lib/locale-text";
import {
  defaultNetworkSize,
  getNetworkSellPrice,
  offeredNetworkSizes,
} from "@/lib/network-pricing";
import { applyPercentOff } from "@/lib/promotions-core";
import {
  isOnSale,
  isProductSizeId,
  productUsesSizeLadder,
  sizeLabel,
  type ProductSizeId,
} from "@/lib/product-sizes";

export function ProductPurchase({
  product,
  locale,
  dictionary,
  addons,
  publicProductUrl,
  contactSettings,
  cityLabel,
  initialSize,
}: {
  product: Product;
  locale: Locale;
  dictionary: Dictionary;
  addons: AddonPublic[];
  publicProductUrl: string;
  contactSettings: ContactSettings;
  cityLabel: string;
  initialSize?: string;
}) {
  const { addProduct } = useCart();
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [added, setAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current != null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const allowLadder = productUsesSizeLadder(product.productType);
  const sizes = allowLadder ? offeredNetworkSizes(product) : [];
  const sized = allowLadder && sizes.length > 0;
  const requestedSize =
    initialSize && isProductSizeId(initialSize) && sizes.includes(initialSize)
      ? initialSize
      : null;
  const [size, setSize] = useState<ProductSizeId | null>(
    allowLadder ? requestedSize || defaultNetworkSize(product) : null,
  );

  const networkUnit =
    getNetworkSellPrice(product, sized ? size : null) ?? product.price;
  const promoted =
    product.promoPercentOff != null && product.promoPercentOff > 0
      ? applyPercentOff(networkUnit, product.promoPercentOff)
      : { price: networkUnit, compareAt: null as number | null };
  const unitPrice = promoted.price;
  const unitCompareAt =
    promoted.compareAt != null && promoted.compareAt > unitPrice
      ? promoted.compareAt
      : null;

  const extras = useMemo(
    () => addons.filter((a) => a.kind === "extra"),
    [addons],
  );
  const partners = useMemo(
    () => addons.filter((a) => a.kind === "partner"),
    [addons],
  );

  const selectedList = useMemo(() => {
    return addons
      .filter((addon) => selected[addon.id])
      .map((addon) => ({
        addon,
        note: notes[addon.id],
      }));
  }, [addons, selected, notes]);

  const extrasTotal = selectedList.reduce(
    (sum, item) => sum + item.addon.price,
    0,
  );
  const total = unitPrice + extrasTotal;

  function toggle(id: string) {
    setSelected((current) => ({ ...current, [id]: !current[id] }));
  }

  function renderGroup(title: string, hint: string, list: AddonPublic[]) {
    if (!list.length) return null;
    return (
      <div>
        <p className="text-[11px] tracking-[0.18em] text-moss uppercase">
          {title}
        </p>
        <p className="mt-1.5 text-xs text-moss sm:text-sm">{hint}</p>
        <ul
          className={`mt-3 gap-2 ${
            list[0]?.kind === "partner"
              ? "grid grid-cols-1 sm:grid-cols-2"
              : "flex flex-col"
          }`}
        >
          {list.map((addon) => {
            const on = Boolean(selected[addon.id]);
            const name = addonDisplayName(addon, locale);
            const description = addonDisplayDescription(addon, locale);
            const partner = addonDisplayPartnerName(addon, locale);
            return (
              <li key={addon.id}>
                <button
                  type="button"
                  onClick={() => toggle(addon.id)}
                  className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition ${
                    on
                      ? "border-citrus/40 bg-citrus/10 shadow-[0_8px_24px_rgba(176,84,44,0.12)]"
                      : "glass border-forest/10 hover:border-citrus/30"
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block text-sm text-forest">{name}</span>
                    {addon.kind === "partner" && partner ? (
                      <span className="mt-0.5 block text-[11px] text-moss">
                        {partner}
                      </span>
                    ) : null}
                    {description && addon.kind !== "partner" ? (
                      <span className="mt-0.5 block text-xs text-moss line-clamp-1">
                        {description}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 text-sm tabular-nums text-forest">
                    +{formatVnd(addon.price, locale)}
                  </span>
                </button>
                {on &&
                addon.requiresNote &&
                addon.slug !== "handwritten-card" ? (
                  <input
                    type="text"
                    value={notes[addon.id] || ""}
                    onChange={(event) =>
                      setNotes((current) => ({
                        ...current,
                        [addon.id]: event.target.value,
                      }))
                    }
                    placeholder={dictionary.product.addonNotePlaceholder}
                    className="mt-2 min-h-11 w-full rounded-full border border-forest/15 bg-white/80 px-4 py-2.5 text-sm outline-none focus:border-citrus"
                  />
                ) : null}
                {on && addon.slug === "handwritten-card" ? (
                  <p className="mt-2 text-xs leading-5 text-moss">
                    {dictionary.product.handwrittenCardCheckoutHint}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-5">
      {sized && sizes.length ? (
        <div>
          <p className="text-[11px] tracking-[0.18em] text-moss uppercase">
            {dictionary.product.sizeLabel}
          </p>
          <div
            className={`mt-2.5 grid gap-2 ${
              sizes.length >= 3
                ? "grid-cols-3"
                : sizes.length === 2
                  ? "grid-cols-2"
                  : "grid-cols-1"
            }`}
          >
            {sizes.map((id) => {
              const price = getNetworkSellPrice(product, id) ?? 0;
              const on = size === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSize(id)}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border px-2 py-2.5 text-center transition ${
                    on
                      ? "border-citrus bg-citrus text-ivory shadow-[0_8px_20px_rgba(176,84,44,0.16)]"
                      : "border-forest/15 bg-white text-forest hover:border-citrus/40"
                  }`}
                >
                  <span className="text-[12px] font-medium leading-tight tracking-wide">
                    {sizeLabel(id, locale)}
                  </span>
                  <span
                    className={`text-[12px] leading-tight tabular-nums ${
                      on ? "text-ivory" : "text-citrus"
                    }`}
                  >
                    {formatVnd(price, locale)}
                  </span>
                </button>
              );
            })}
          </div>
          {size && product.sizeNotes?.[size]?.[locale]?.trim() ? (
            <p className="mt-2 text-sm text-moss">
              {product.sizeNotes[size]![locale]}
            </p>
          ) : null}
          <p className="mt-3 text-xs text-moss sm:text-sm">
            {dictionary.product.customSizeHint}{" "}
            <Link
              href={`/${locale}/custom`}
              className="text-citrus underline-offset-2 hover:underline"
            >
              {dictionary.product.customSizeCta}
            </Link>
          </p>
        </div>
      ) : null}

      {renderGroup(
        dictionary.product.addonsTitle,
        dictionary.product.addonsHint,
        extras,
      )}
      {renderGroup(
        dictionary.product.partnersTitle,
        dictionary.product.partnersHint,
        partners,
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] tracking-[0.14em] text-moss uppercase">
            {extrasTotal > 0
              ? dictionary.product.withExtras
              : dictionary.product.totalLabel}
          </p>
          {extrasTotal === 0 && isOnSale(unitPrice, unitCompareAt) ? (
            <div className="mt-1">
              <SalePrice
                price={unitPrice}
                compareAt={unitCompareAt}
                locale={locale}
                size="lg"
              />
            </div>
          ) : (
            <p className="serif mt-1 text-2xl text-citrus tabular-nums sm:text-3xl">
              {formatVnd(total, locale)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            addProduct(product, locale, selectedList, {
              size: size || undefined,
              unitPrice,
            });
            setAdded(true);
            if (addedTimerRef.current != null) {
              window.clearTimeout(addedTimerRef.current);
            }
            addedTimerRef.current = window.setTimeout(
              () => setAdded(false),
              1600,
            );
          }}
          className="min-h-12 shrink-0 rounded-full bg-citrus px-8 py-3 text-[12px] tracking-[0.18em] text-ivory uppercase transition hover:bg-citrus/90"
        >
          {added ? dictionary.product.added : dictionary.product.add}
        </button>
      </div>
      <ProductContact slug={product.slug} locale={locale} settings={contactSettings} message={productContactMessage({
        locale, name: pickLocaleText(product.names, locale), sku: product.sku,
        size: sized && size ? sizeLabel(size, locale) : undefined, price: unitPrice, url: publicProductUrl,
        city: cityLabel,
      })} />
    </div>
  );
}
