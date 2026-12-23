import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata, contactPageJsonLd } from "@/lib/seo";
import { ContactStudios } from "@/components/contact-studios";
import { LEGAL_SELLER } from "@/lib/legal-seller";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/contact">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.contact.seoTitle,
    description: t.contact.seoDescription,
    pathWithoutLocale: "/contact",
  });
}

export default async function ContactPage({
  params,
}: PageProps<"/[locale]/contact">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const c = t.contact;
  const jsonLd = contactPageJsonLd(locale, {
    name: c.seoTitle,
    description: c.seoDescription,
  });

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <section className="border-b border-forest/10 bg-[linear-gradient(168deg,#fff8f2_0%,#ffe9dc_48%,#f7d7c6_100%)]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-5 sm:py-16">
          <p className="text-[11px] tracking-[0.28em] text-citrus uppercase">
            {c.kicker}
          </p>
          <h1 className="serif mt-3 max-w-2xl text-4xl text-forest sm:text-5xl">
            {c.title}
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-moss">
            {c.intro}
          </p>
          <p className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link
              href={`/${locale}/shop`}
              className="inline-flex min-h-11 items-center text-citrus underline-offset-2 hover:underline"
            >
              {t.nav.shop}
            </Link>
            <Link
              href={`/${locale}/delivery`}
              className="inline-flex min-h-11 items-center text-citrus underline-offset-2 hover:underline"
            >
              {t.nav.delivery}
            </Link>
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-5 sm:py-16">
        <ContactStudios locale={locale} dictionary={t} />

        <aside className="mt-12 max-w-3xl border-t border-forest/10 pt-8 text-sm leading-7 text-moss">
          <p>{c.operatorNote}</p>
          <p className="mt-3">
            <a
              href={`mailto:${LEGAL_SELLER.email}`}
              className="text-forest underline-offset-2 hover:text-citrus hover:underline"
            >
              {LEGAL_SELLER.email}
            </a>
          </p>
        </aside>
      </section>
    </div>
  );
}
