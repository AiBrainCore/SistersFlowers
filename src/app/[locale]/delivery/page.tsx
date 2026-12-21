import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { DeliveryCalculator } from "@/components/delivery-calculator";
import {
  LaunchPromises,
  deliveryLaunchPromises,
} from "@/components/launch-promises";
import {
  getDeliveryConfig,
  listActiveDeliveryZones,
} from "@/lib/delivery-settings";
import { formatVnd } from "@/data/products";
import { getActiveCity } from "@/lib/locations";
import { deliveryEngineV2Enabled } from "@/lib/delivery-engine/flag";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/delivery">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.delivery.seoTitle,
    description: t.delivery.seoDescription,
    pathWithoutLocale: "/delivery",
  });
}

export default async function DeliveryPage({
  params,
}: PageProps<"/[locale]/delivery">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const city = await getActiveCity();
  const v2 = deliveryEngineV2Enabled();
  const [config, zones, v2Settings] = await Promise.all([
    getDeliveryConfig(city.slug),
    listActiveDeliveryZones(city.slug),
    v2 ? getDeliveryEngineSettings() : Promise.resolve(null),
  ]);

  const guide = [
    {
      range: `0–${config.includedKm} km`,
      price: formatVnd(config.baseFee, locale),
      note: t.delivery.guideNear,
    },
    {
      range: `${config.includedKm}–${config.midKm} km`,
      price: formatVnd(config.midFee, locale),
      note: t.delivery.guideMid,
    },
    {
      range: `${config.midKm}–${config.maxKm} km`,
      price: formatVnd(config.maxFee, locale),
      note: t.delivery.guideFar,
    },
  ];

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <p className="text-[11px] tracking-[0.28em] text-rose uppercase">
        {t.delivery.kicker}
      </p>
      <h1 className="serif mt-3 max-w-3xl text-5xl text-forest">
        {v2 ? t.delivery.v2Title : t.delivery.title}
      </h1>
      <p className="mt-5 max-w-xl text-sm leading-7 text-moss">
        {v2 && v2Settings
          ? t.delivery.v2Intro
              .replaceAll("{km}", String(v2Settings.baseDistanceMeters / 1000))
              .replace("{fee}", formatVnd(v2Settings.baseFeeVnd, locale))
              .replace("{threshold}", formatVnd(v2Settings.freeDeliveryThresholdVnd, locale))
              .replace("{extra}", formatVnd(v2Settings.additionalKmFeeVnd, locale))
          : t.delivery.intro}
      </p>

      {v2 && v2Settings ? (
        <div className="mt-10 max-w-xl space-y-3 text-sm leading-7 text-moss">
          <p>
            {t.delivery.feeLabel}: {formatVnd(v2Settings.baseFeeVnd, locale)} ·{" "}
            {v2Settings.baseDistanceMeters / 1000} km
          </p>
          <p>
            {t.cart.freeDeliveryReady.replace(
              "{km}",
              String(v2Settings.freeDeliveryDistanceMeters / 1000),
            )}
          </p>
          <p>
            +{formatVnd(v2Settings.additionalKmFeeVnd, locale)} / km
          </p>
        </div>
      ) : (
      <div className="mt-12">
        <DeliveryCalculator
          locale={locale}
          dictionary={t}
          config={config}
          zones={zones}
          citySlug={city.slug}
        />
        {city.slug === "danang" ? (
          <p className="mt-5 max-w-xl text-sm leading-7 text-moss">
            {t.delivery.freeDeliveryNote}
          </p>
        ) : null}
      </div>
      )}

      {!v2 ? (
      <div className="mt-14 grid gap-6 border-t border-forest/10 pt-12 md:grid-cols-3">
        {guide.map((item) => (
          <div key={item.range}>
            <p className="text-[11px] tracking-[0.18em] text-moss uppercase">
              {item.range}
            </p>
            <p className="serif mt-2 text-2xl text-forest">{item.price}</p>
            <p className="mt-2 text-sm leading-7 text-moss">{item.note}</p>
          </div>
        ))}
      </div>
      ) : null}

      <LaunchPromises
        className="mt-14"
        items={deliveryLaunchPromises(t)}
      />

      <div className="mt-12 flex flex-wrap gap-4">
        <Link
          href={`/${locale}/shop`}
          className="rounded-full bg-forest px-6 py-3 text-[12px] tracking-[0.16em] text-ivory uppercase"
        >
          {t.delivery.shopCta}
        </Link>
        <Link
          href={`/${locale}/checkout`}
          className="rounded-full border border-forest/25 px-6 py-3 text-[12px] tracking-[0.16em] uppercase"
        >
          {t.delivery.checkoutCta}
        </Link>
      </div>
    </div>
  );
}
