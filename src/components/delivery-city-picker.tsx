"use client";

import { useState } from "react";
import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useCart } from "@/context/cart-context";
import { useLocation } from "@/context/location-context";
import { cityDisplayName } from "@/lib/city-display";

export type DeliveryStudioCard = {
  slug: string;
  image: string;
  address: string;
};

export function DeliveryCityPicker({
  locale,
  dictionary,
  studios,
}: {
  locale: Locale;
  dictionary: Dictionary;
  studios: DeliveryStudioCard[];
}) {
  const { cities, activeCity, setCity, pending } = useLocation();
  const { count } = useCart();
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const t = dictionary.location;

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

  const pendingCity = cities.find((city) => city.slug === pendingSlug);
  const pendingName = pendingCity ? cityDisplayName(pendingCity, locale) : "";

  return (
    <div>
      <p className="text-[11px] tracking-[0.18em] text-citrus uppercase">
        {t.deliveringIn}
      </p>
      <p className="mt-1 max-w-xl text-sm leading-6 text-moss">
        {t.heroSwitchHint}
      </p>
      <div
        role="group"
        aria-label={t.chooseCity}
        className="mt-4 grid grid-cols-2 gap-3 sm:gap-4"
      >
        {cities.map((city) => {
          const studio = studios.find((item) => item.slug === city.slug);
          const name = cityDisplayName(city, locale);
          const selected = city.slug === activeCity.slug;
          const disabled = pending || city.status !== "open";
          return (
            <button
              key={city.slug}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => requestCity(city.slug)}
              className={`overflow-hidden rounded-[1.25rem] border text-left transition disabled:opacity-45 ${
                selected
                  ? "border-citrus bg-white shadow-[0_12px_28px_rgba(194,71,18,0.16)]"
                  : "border-forest/10 bg-white hover:border-citrus/40"
              }`}
            >
              <span className="relative block aspect-[4/3] bg-cream">
                {studio ? (
                  <Image
                    src={studio.image}
                    alt={name}
                    fill
                    sizes="(max-width: 640px) 50vw, 280px"
                    className="object-cover"
                  />
                ) : null}
              </span>
              <span className="flex items-start justify-between gap-2 px-3 py-3">
                <span>
                  <span className="serif block text-lg leading-none text-forest sm:text-xl">
                    {name}
                  </span>
                  {studio?.address ? (
                    <span className="mt-1.5 block text-xs leading-4 text-moss">
                      {studio.address}
                    </span>
                  ) : null}
                </span>
                {selected ? (
                  <span
                    className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-citrus text-xs text-white"
                    aria-hidden
                  >
                    ✓
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>

      {pendingSlug && pendingCity ? (
        <div className="glass-menu mt-3 max-w-md rounded-2xl p-3">
          <p className="text-[10px] tracking-[0.16em] text-moss uppercase">
            {t.switchConfirmTitle}
          </p>
          <p className="mt-2 text-sm leading-5 text-forest">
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
      ) : null}
    </div>
  );
}
