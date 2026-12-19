import Image from "next/image";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { InquiryForm } from "@/components/inquiry-form";
import { buildPageMetadata } from "@/lib/seo";

const image = "/bouquets/b-11.jpg";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/weddings">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.weddings.seoTitle,
    description: t.weddings.seoDescription,
    pathWithoutLocale: "/weddings",
  });
}

export default async function WeddingsPage({
  params,
}: PageProps<"/[locale]/weddings">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);

  return (
    <div>
      <section className="relative h-[48vh] min-h-[320px]">
        <Image
          src={image}
          alt={t.weddings.heroAlt}
          fill
          className="object-cover"
          sizes="100vw"
        />
        <div className="absolute inset-0 bg-forest/45" />
        <div className="relative mx-auto flex h-full max-w-6xl items-end px-5 pb-10 text-ivory">
          <div>
            <p className="text-[11px] tracking-[0.28em] uppercase">{t.weddings.kicker}</p>
            <h1 className="serif mt-3 max-w-2xl text-4xl sm:text-6xl">
              {t.weddings.title}
            </h1>
          </div>
        </div>
      </section>
      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-16 lg:grid-cols-2">
        <p className="max-w-md text-sm leading-7 text-moss">{t.weddings.intro}</p>
        <InquiryForm dictionary={t} variant="wedding" />
      </section>
    </div>
  );
}
