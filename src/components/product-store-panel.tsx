import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { cityDisplayName } from "@/lib/city-display";
import type { ProductSizeId } from "@/lib/product-sizes";
import type { CityPublic } from "@/lib/locations";
import {
  storeCodeForCitySlug,
  STORE_CODE_QUERY,
} from "@/lib/local-stores";
import { STUDIO_CONTACTS, studioMapsUrl } from "@/lib/studio-contacts";

export function ProductCitySwitch({
  locale,
  dictionary,
  city,
  slug,
  available,
  requestedSize,
}: {
  locale: Locale;
  dictionary: Dictionary;
  city: CityPublic;
  slug: string;
  available: boolean;
  requestedSize?: ProductSizeId;
}) {
  const studio = STUDIO_CONTACTS.find((item) => item.slug === city.slug);
  const cities = [
    {
      slug: "danang" as const,
      label: cityDisplayName({ slug: "danang", nameEn: "Da Nang", nameVi: "Đà Nẵng" }, locale),
    },
    {
      slug: "dalat" as const,
      label: cityDisplayName({ slug: "dalat", nameEn: "Da Lat", nameVi: "Đà Lạt" }, locale),
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[11px] tracking-[0.24em] text-citrus uppercase">
          {dictionary.product.handmade.replace(
            "{city}",
            cityDisplayName(city, locale),
          )}
        </p>
        <div
          className="inline-flex rounded-full border border-forest/15 bg-white/80 p-0.5"
          role="group"
          aria-label={dictionary.product.storeSwitch}
        >
          {cities.map((item) => {
            const code = storeCodeForCitySlug(item.slug);
            const selected = city.slug === item.slug;
            return (
              <Link
                key={item.slug}
                href={`/${locale}/shop/${slug}?${STORE_CODE_QUERY}=${code}${requestedSize ? `&size=${requestedSize}` : ""}`}
                aria-current={selected ? "true" : undefined}
                className={`inline-flex min-h-11 items-center rounded-full px-3 text-xs ${
                  selected
                    ? "bg-citrus text-white"
                    : "text-forest hover:bg-cream"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <p className="font-medium text-forest">
          {available
            ? dictionary.product.storeAvailable
            : dictionary.product.storeUnavailable}
        </p>
        {studio ? (
          <a
            href={studioMapsUrl(studio)}
            className="inline-flex min-h-11 items-center text-forest underline-offset-2 hover:underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            {dictionary.product.storeMaps}
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function UnknownStoreNotice({
  locale,
  dictionary,
  slug,
}: {
  locale: Locale;
  dictionary: Dictionary;
  slug: string;
}) {
  return (
    <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="serif text-3xl text-forest">
        {dictionary.product.storeUnknownTitle}
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-moss">
        {dictionary.product.storeUnknownBody}
      </p>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link
          href={`/${locale}/shop/${slug}?${STORE_CODE_QUERY}=SF-DANANG`}
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-citrus px-5 text-sm text-white"
        >
          {dictionary.product.storeChooseDanang}
        </Link>
        <Link
          href={`/${locale}/shop/${slug}?${STORE_CODE_QUERY}=SF-DALAT`}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-forest/15 px-5 text-sm text-forest"
        >
          {dictionary.product.storeChooseDalat}
        </Link>
      </div>
    </section>
  );
}
