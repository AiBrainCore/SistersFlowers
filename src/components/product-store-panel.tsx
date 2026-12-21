import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { cityDisplayName } from "@/lib/city-display";
import { formatVnd } from "@/data/products";
import type { CityPublic } from "@/lib/locations";
import {
  storeCodeForCitySlug,
  STORE_CODE_QUERY,
} from "@/lib/local-stores";
import {
  STUDIO_CONTACTS,
  studioMapsUrl,
  studioPrimaryPhone,
} from "@/lib/studio-contacts";

export function ProductStorePanel({
  locale,
  dictionary,
  city,
  slug,
  price,
  fromPrice,
  available,
}: {
  locale: Locale;
  dictionary: Dictionary;
  city: CityPublic;
  slug: string;
  price: number;
  fromPrice: boolean;
  available: boolean;
}) {
  const studio = STUDIO_CONTACTS.find((item) => item.slug === city.slug);
  const cityName = cityDisplayName(city, locale);
  const storeName = `Sisters Flowers ${cityName}`;
  const address =
    locale === "vi"
      ? city.primaryBranch?.addressVi || studio?.addressVi || cityName
      : city.primaryBranch?.addressEn || studio?.addressEn || cityName;
  const otherSlug = city.slug === "dalat" ? "danang" : "dalat";
  const otherCode = storeCodeForCitySlug(otherSlug);
  const otherName = cityDisplayName(
    { slug: otherSlug, nameEn: otherSlug, nameVi: otherSlug },
    locale,
  );
  const phone = studio ? studioPrimaryPhone(studio) : null;
  const priceLabel = fromPrice
    ? `${dictionary.product.fromPrice} ${formatVnd(price, locale)}`
    : formatVnd(price, locale);

  return (
    <aside className="border-b border-forest/10 bg-[#FFF4EB]">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-3 sm:px-6 lg:px-8">
        <p className="text-[11px] tracking-[0.18em] text-citrus uppercase">
          {dictionary.product.storeKicker}
        </p>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="min-w-0">
            <p className="serif text-xl text-forest sm:text-2xl">{storeName}</p>
            <p className="mt-1 text-sm leading-5 text-moss">{address}</p>
          </div>
          <p className="serif text-2xl text-citrus tabular-nums">{priceLabel}</p>
        </div>
        <p className="text-sm font-medium text-forest">
          {available
            ? dictionary.product.storeAvailable
            : dictionary.product.storeUnavailable}
        </p>
        <p className="text-sm leading-5 text-moss">
          {dictionary.product.storePickup}
          <span aria-hidden="true"> · </span>
          {dictionary.product.storeDelivery}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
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
          {phone ? (
            <a
              href={`tel:+${phone.digits}`}
              className="inline-flex min-h-11 items-center text-forest underline-offset-2 hover:underline"
            >
              {phone.display}
            </a>
          ) : null}
          {otherCode ? (
            <Link
              href={`/${locale}/shop/${slug}?${STORE_CODE_QUERY}=${otherCode}`}
              className="inline-flex min-h-11 items-center text-citrus underline-offset-2 hover:underline"
            >
              {dictionary.product.storeOther.replace("{store}", otherName)}
            </Link>
          ) : null}
        </div>
      </div>
    </aside>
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
