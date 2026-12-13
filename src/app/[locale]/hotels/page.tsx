import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { InquiryForm } from "@/components/inquiry-form";
import { buildPageMetadata } from "@/lib/seo";

const image = "/bouquets/b-14.jpg";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/hotels">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.hotels.seoTitle,
    description: t.hotels.seoDescription,
    pathWithoutLocale: "/hotels",
  });
}

export default async function HotelsPage({
  params,
}: PageProps<"/[locale]/hotels">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);

  return (
    <div className="mx-auto grid max-w-6xl items-start gap-12 px-5 py-16 lg:grid-cols-[1.1fr_0.9fr]">
      <div>
        <p className="text-[11px] tracking-[0.28em] text-rose uppercase">
          {t.hotels.kicker}
        </p>
        <h1 className="serif mt-3 text-5xl text-forest">{t.hotels.title}</h1>
        <p className="mt-5 max-w-md text-sm leading-7 text-moss">{t.hotels.intro}</p>
        <ul className="mt-8 max-w-md space-y-3 text-sm leading-6 text-moss">
          <li className="border-l-2 border-citrus/50 pl-3">{t.hotels.pointPhoto}</li>
          <li className="border-l-2 border-citrus/50 pl-3">
            {t.hotels.pointReception}
          </li>
          <li className="border-l-2 border-citrus/50 pl-3">
            {t.hotels.pointOverseas}
          </li>
        </ul>
        <div className="relative mt-10 h-80 overflow-hidden rounded-[2.5rem]">
          <Image
            src={image}
            alt={t.hotels.heroAlt}
            fill
            className="object-cover"
            sizes="50vw"
          />
        </div>
      </div>
      <InquiryForm dictionary={t} variant="hotel" />
    </div>
  );
}
