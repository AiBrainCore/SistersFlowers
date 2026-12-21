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
  const settings = await getDeliveryEngineSettings();
  const km = String(settings.baseDistanceMeters / 1000);
  const fee = formatVnd(settings.baseFeeVnd, locale);
  const threshold = formatVnd(settings.freeDeliveryThresholdVnd, locale);
  const extra = formatVnd(settings.additionalKmFeeVnd, locale);

  return (
    <div className="mx-auto max-w-6xl px-5 py-16">
      <p className="text-[11px] tracking-[0.28em] text-rose uppercase">
        {t.delivery.kicker}
      </p>
      <h1 className="serif mt-3 max-w-3xl text-5xl text-forest">
        {t.delivery.v2Title}
      </h1>
      <p className="mt-5 max-w-xl text-sm leading-7 text-moss">
        {t.delivery.v2Intro
          .replaceAll("{km}", km)
          .replaceAll("{fee}", fee)
          .replaceAll("{threshold}", threshold)
          .replaceAll("{extra}", extra)}
      </p>

      <div className="mt-10 max-w-xl space-y-3 text-sm leading-7 text-moss">
        <p>
          {city.slug === "dalat" ? t.delivery.cityDalat : t.delivery.cityDanang}
        </p>
        <p>
          {t.delivery.feeLabel}: {fee} · {km} km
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
