import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import {
  LaunchPromises,
  deliveryLaunchPromises,
} from "@/components/launch-promises";
import { formatVnd } from "@/data/products";
import { getActiveCity } from "@/lib/locations";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";
import { buildPageMetadata } from "@/lib/seo";
import { DeliveryCityPicker } from "@/components/delivery-city-picker";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { cityDisplayName } from "@/lib/city-display";

export const dynamic = "force-dynamic";

function deliveryCityQuery(
  value: string | string[] | undefined,
): "danang" | "dalat" | null {
  const raw = Array.isArray(value) ? value[0] : value;
  const city = raw?.trim().toLowerCase();
  return city === "danang" || city === "dalat" ? city : null;
}

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/[locale]/delivery">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  const city = deliveryCityQuery((await searchParams).city);
  const title =
    city === "dalat"
      ? t.delivery.seoTitleDalat
      : city === "danang"
        ? t.delivery.seoTitleDanang
        : t.delivery.seoTitle;
  const description =
    city === "dalat"
      ? t.delivery.seoDescriptionDalat
      : city === "danang"
        ? t.delivery.seoDescriptionDanang
        : t.delivery.seoDescription;
  return buildPageMetadata({
    locale: locale as Locale,
    title,
    description,
    pathWithoutLocale: city ? `/delivery?city=${city}` : "/delivery",
  });
}

export default async function DeliveryPage({
  params,
}: PageProps<"/[locale]/delivery">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const city = await getActiveCity();
  const settings = await getDeliveryEngineSettings();
  const km = String(settings.baseDistanceMeters / 1000);
  const fee = formatVnd(settings.baseFeeVnd, locale);
  const threshold = formatVnd(settings.freeDeliveryThresholdVnd, locale);
  const extra = formatVnd(settings.additionalKmFeeVnd, locale);
  const studios = STUDIO_CONTACTS.map((studio) => ({
    slug: studio.slug,
    image: studio.image,
    address: (locale === "vi" ? studio.addressVi : studio.addressEn)
      .split(",")[0]!
      .trim(),
  }));
  const cityName = cityDisplayName(city, locale);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <p className="text-[11px] tracking-[0.28em] text-citrus uppercase">
        {t.delivery.kicker}
      </p>
      <h1 className="serif mt-3 max-w-3xl text-4xl text-forest sm:text-5xl">
        {t.delivery.v2Title}
      </h1>
      <p className="mt-5 max-w-2xl text-sm leading-7 text-moss">
        {t.delivery.v2Intro
          .replaceAll("{km}", km)
          .replaceAll("{fee}", fee)
          .replaceAll("{threshold}", threshold)
          .replaceAll("{extra}", extra)}
      </p>

      <div className="mt-8 max-w-3xl">
        <DeliveryCityPicker
          locale={locale}
          dictionary={t}
          studios={studios}
        />
      </div>

      <div className="mt-8 max-w-3xl rounded-[1.5rem] border border-citrus/15 bg-white px-5 py-5 shadow-[0_12px_32px_rgba(44,41,38,0.06)]">
        <p className="text-[11px] tracking-[0.16em] text-citrus uppercase">
          {cityName}
        </p>
        <div className="mt-3 space-y-2 text-sm leading-6 text-moss">
          <p className="text-forest">
            {city.slug === "dalat" ? t.delivery.cityDalat : t.delivery.cityDanang}
          </p>
          <p>
            {t.delivery.feeLabel}:{" "}
            <span className="font-medium text-citrus">
              {fee} · {km} km
            </span>
          </p>
          <p>
            {t.delivery.freeWithin
              .replace("{threshold}", threshold)
              .replace("{km}", km)}
          </p>
          <p>
            {t.delivery.beyondFree
              .replace("{km}", km)
              .replace("{fee}", fee)
              .replace("{extra}", extra)}
          </p>
          <p>{t.delivery.pickupNote}</p>
        </div>
      </div>

      <LaunchPromises
        className="mt-10"
        items={deliveryLaunchPromises(t)}
      />

      <section className="mt-10 max-w-3xl">
        <h2 className="serif text-3xl text-forest">{t.delivery.faqTitle}</h2>
        <dl className="mt-4 space-y-4">
          {[
            [t.delivery.faqFeeQ, t.delivery.faqFeeA],
            [t.delivery.faqFreeQ, t.delivery.faqFreeA],
            [t.delivery.faqPickupQ, t.delivery.faqPickupA],
            [t.delivery.faqCityQ, t.delivery.faqCityA],
          ].map(([question, answer]) => (
            <div
              key={question}
              className="rounded-2xl border border-forest/10 bg-white px-4 py-4"
            >
              <dt className="text-sm font-medium text-forest">{question}</dt>
              <dd className="mt-2 text-sm leading-6 text-moss">
                {answer
                  .replaceAll("{km}", km)
                  .replaceAll("{fee}", fee)
                  .replaceAll("{threshold}", threshold)
                  .replaceAll("{extra}", extra)
                  .replaceAll("{city}", cityName)}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              [t.delivery.faqFeeQ, t.delivery.faqFeeA],
              [t.delivery.faqFreeQ, t.delivery.faqFreeA],
              [t.delivery.faqPickupQ, t.delivery.faqPickupA],
              [t.delivery.faqCityQ, t.delivery.faqCityA],
            ].map(([question, answer]) => ({
              "@type": "Question",
              name: question,
              acceptedAnswer: {
                "@type": "Answer",
                text: answer
                  .replaceAll("{km}", km)
                  .replaceAll("{fee}", fee)
                  .replaceAll("{threshold}", threshold)
                  .replaceAll("{extra}", extra)
                  .replaceAll("{city}", cityName),
              },
            })),
          }),
        }}
      />

      <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link
          href={`/${locale}/shop?city=${city.slug}`}
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-citrus px-6 text-[12px] tracking-[0.16em] text-white uppercase"
        >
          {t.delivery.shopCta}
        </Link>
        <Link
          href={`/${locale}/checkout`}
          className="inline-flex min-h-12 items-center justify-center rounded-full border border-forest/20 px-6 text-[12px] tracking-[0.16em] text-forest uppercase"
        >
          {t.delivery.checkoutCta}
        </Link>
      </div>
    </div>
  );
}
