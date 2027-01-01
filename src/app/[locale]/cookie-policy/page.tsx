import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale } from "@/i18n/config";
import { COOKIE_COPY } from "@/lib/cookie-consent-copy";
import { CookiePreferencesButton } from "@/components/cookie-consent";
import { buildPageMetadata } from "@/lib/seo";

export async function generateMetadata({params}: PageProps<"/[locale]/cookie-policy">): Promise<Metadata> {
  const {locale} = await params;
  if (!isLocale(locale)) return {};
  const copy = COOKIE_COPY[locale];
  return buildPageMetadata({ locale, title: copy.policy, description: copy.policyIntro, pathWithoutLocale: "/cookie-policy" });
}

export default async function CookiePolicyPage({params}: PageProps<"/[locale]/cookie-policy">) {
  const {locale} = await params;
  if (!isLocale(locale)) notFound();
  const copy = COOKIE_COPY[locale];
  const sections = [
    {title:copy.essential,body:copy.essentialBody},
    {title:copy.analytics,body:copy.analyticsBody},
    {title:copy.advertising,body:copy.advertisingBody},
    {title:copy.change,body:copy.choiceBody},
  ];
  return <div className="mx-auto max-w-2xl px-4 py-14 sm:px-5 sm:py-16">
    <h1 className="serif text-4xl text-forest sm:text-5xl">{copy.policy}</h1>
    <p className="mt-5 text-sm leading-7 text-moss">{copy.policyIntro}</p>
    <div className="mt-10 space-y-8">
      {sections.map((s) => <section key={s.title}>
        <h2 className="serif text-2xl text-forest">{s.title}</h2>
        <p className="mt-2 text-sm leading-7 text-moss">{s.body}</p>
      </section>)}
    </div>
    <div className="mt-10 flex flex-wrap items-center gap-4">
      <CookiePreferencesButton locale={locale} className="min-h-11 rounded-full bg-[#a54f2c] px-5 text-sm font-semibold text-white"/>
      <Link href={`/${locale}/privacy`} className="text-sm text-citrus underline underline-offset-4">{copy.privacy}</Link>
    </div>
  </div>;
}
