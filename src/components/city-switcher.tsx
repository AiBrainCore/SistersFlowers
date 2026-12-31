"use client";

import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useCart } from "@/context/cart-context";
import { useLocation } from "@/context/location-context";
import { cityDisplayName } from "@/lib/city-display";
import { IconPin } from "@/components/nav-icons";

export function CitySwitcher({
  locale,
  dictionary,
  variant = "compact",
  tone = "default",
}: {
  locale: Locale;
  dictionary: Dictionary;
  /** Kept for call-site compat; unused with the inline switcher */
  align?: "left" | "right";
  /** compact = header under logo; editorial = homepage delivery row */
  variant?: "compact" | "editorial";
  /** onBrand = white type for the citrus glass header */
  tone?: "default" | "onBrand";
}) {
  const { cities, activeCity, setCity, pending } = useLocation();
  const { count } = useCart();
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const t = dictionary.location;
  const isEditorial = variant === "editorial";
  const onBrand = tone === "onBrand" && !isEditorial;

  async function applyCity(slug: string, clearCart: boolean) {
    setPendingSlug(null);
    await setCity(slug, { clearCart });
  }

  function requestCity(slug: string) {
    if (slug === activeCity.slug || pending) return;
    if (count > 0) {
      setPendingSlug(slug);
      return;
    }
    void applyCity(slug, false);
  }

  const pendingCity = cities.find((c) => c.slug === pendingSlug);
  const pendingName = pendingCity
    ? cityDisplayName(pendingCity, locale)
    : "";

  const confirmPanel =
    pendingSlug && pendingCity ? (
      <div
        className={`glass-menu absolute top-full left-0 z-50 mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-2xl p-3 ${isEditorial ? "sm:w-[18rem]" : ""}`}
      >
        <p className="text-[10px] tracking-[0.16em] text-moss uppercase">
          {t.switchConfirmTitle}
        </p>
        <p className="mt-2 text-sm leading-5 text-forest normal-case tracking-normal">
          {t.switchConfirmBody
            .replace("{count}", String(count))
            .replace("{city}", pendingName)}
        </p>
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={pending}
              onClick={() => void applyCity(pendingSlug, false)}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-citrus px-3 text-[11px] tracking-[0.12em] text-white uppercase disabled:opacity-60"
            >
              {t.switchConfirmKeep}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void applyCity(pendingSlug, true)}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-forest px-3 text-[11px] tracking-[0.12em] text-ivory uppercase disabled:opacity-60"
            >
              {t.switchConfirmClear}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setPendingSlug(null)}
            className="inline-flex min-h-10 w-full items-center justify-center text-[11px] tracking-[0.12em] text-moss uppercase"
          >
            {t.switchConfirmCancel}
          </button>
        </div>
      </div>
    ) : null;

  if (isEditorial) {
    return (
      <div className="relative flex min-w-0 flex-wrap items-center gap-x-3">
        <p className="flex items-center gap-1.5 text-sm text-forest">
          <IconPin className="h-4 w-4 shrink-0 text-citrus" />
          {t.deliveringIn}
        </p>
        <div
          role="group"
          aria-label={t.chooseCity}
          className="flex max-w-full flex-wrap gap-x-2"
        >
          {cities.map((city) => {
            const name = cityDisplayName(city, locale);
            const selected = city.slug === activeCity.slug;
            const disabled = pending || city.status !== "open";
            return (
              <button
                key={city.slug}
                type="button"
                aria-pressed={selected}
                aria-current={selected ? "true" : undefined}
                disabled={disabled}
                onClick={() => requestCity(city.slug)}
                className="group inline-flex min-h-11 items-center rounded-full focus-visible:outline-2 focus-visible:outline-citrus disabled:opacity-45"
              >
                <span className={`inline-flex min-h-8 items-center rounded-full border px-3 py-1 text-[13px] leading-tight font-medium ${
                  selected
                    ? "border-citrus bg-citrus text-white"
                    : "border-forest/15 bg-white/60 text-forest group-hover:border-citrus/60"
                }`}>
                  {name}
                </span>
              </button>
            );
          })}
        </div>
        {confirmPanel}
      </div>
    );
  }

  return (
    <div className="relative mt-1">
      <div
        role="group"
        aria-label={t.chooseCity}
        className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] tracking-[0.16em] uppercase"
      >
        {cities.map((city, index) => {
          const name = cityDisplayName(city, locale);
          const selected = city.slug === activeCity.slug;
          const disabled = pending || city.status !== "open";
          return (
            <span
              key={city.slug}
              className="inline-flex items-center gap-x-1.5"
            >
              {index > 0 ? (
                <span
                  aria-hidden
                  className={onBrand ? "text-white/45" : "text-moss/45"}
                >
                  ·
                </span>
              ) : null}
              <button
                type="button"
                aria-pressed={selected}
                aria-current={selected ? "true" : undefined}
                disabled={disabled}
                onClick={() => requestCity(city.slug)}
                className={`inline-flex min-h-8 items-center gap-1 rounded-sm px-0.5 transition disabled:opacity-45 ${
                  selected
                    ? onBrand
                      ? "font-semibold text-white"
                      : "font-semibold text-citrus"
                    : onBrand
                      ? "font-medium text-white/65 hover:text-white"
                      : "font-medium text-moss/65 hover:text-citrus"
                }`}
              >
                {selected ? (
                  <IconPin
                    className={
                      onBrand
                        ? "h-2.5 w-2.5 shrink-0 text-white"
                        : "h-2.5 w-2.5 shrink-0 text-citrus"
                    }
                    aria-hidden
                  />
                ) : null}
                {name}
              </button>
            </span>
          );
        })}
      </div>
      {confirmPanel}
    </div>
  );
}
