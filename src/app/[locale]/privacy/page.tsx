import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { COOKIE_COPY } from "@/lib/cookie-consent-copy";
import { CookiePreferencesButton } from "@/components/cookie-consent";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.privacy.title,
    description: t.privacy.intro,
    pathWithoutLocale: "/privacy",
  });
}

export default async function PrivacyPage({
  params,
}: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const p = t.privacy;
  const cookie = COOKIE_COPY[locale];

  const sections = [
    { title: p.collectTitle, body: p.collectBody },
    { title: p.useTitle, body: p.useBody },
    { title: p.shareTitle, body: p.shareBody },
    { title: p.keepTitle, body: p.keepBody },
    { title: p.rightsTitle, body: p.rightsBody },
    { title: p.contactTitle, body: p.contactBody },
  ] as const;

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-5 sm:py-16">
      <p className="text-[11px] tracking-[0.28em] text-citrus uppercase">
        {p.kicker}
      </p>
      <h1 className="serif mt-3 text-4xl text-forest sm:text-5xl">{p.title}</h1>
      <p className="mt-5 text-sm leading-7 text-moss">{p.intro}</p>

      <div className="mt-10 space-y-8 text-sm leading-7 text-forest">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="serif text-2xl text-forest">{section.title}</h2>
            <p className="mt-2 text-moss">{section.body}</p>
          </section>
        ))}
        <section>
          <h2 className="serif text-2xl text-forest">{cookie.policy}</h2>
          <p className="mt-2 text-moss">{cookie.privacyAddendum}</p>
          <div className="mt-2 flex flex-wrap gap-4">
            <Link href={`/${locale}/cookie-policy`} className="text-citrus underline underline-offset-4">{cookie.policy}</Link>
            <CookiePreferencesButton locale={locale} />
          </div>
        </section>
      </div>

      <div className="mt-12 flex flex-wrap gap-4 text-sm">
        <Link
          href={`/${locale}/terms`}
          className="inline-flex min-h-11 items-center text-moss underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.terms}
        </Link>
        <Link
          href={`/${locale}/contact`}
          className="inline-flex min-h-11 items-center text-moss underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.contact}
        </Link>
      </div>
    </div>
  );
}
