import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata } from "@/lib/seo";
import { SellerDisclosure } from "@/components/seller-disclosure";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/terms">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.terms.title,
    description: t.terms.intro,
    pathWithoutLocale: "/terms",
  });
}

export default async function TermsPage({
  params,
}: PageProps<"/[locale]/terms">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const p = t.terms;

  const sections = [
    { title: p.sellerTitle, body: p.sellerBody },
    { title: p.ordersTitle, body: p.ordersBody },
    { title: p.pricesTitle, body: p.pricesBody },
    { title: p.inspectionTitle, body: p.inspectionBody },
    { title: p.deliveryTitle, body: p.deliveryBody },
    { title: p.paymentTitle, body: p.paymentBody },
    { title: p.returnsTitle, body: p.returnsBody },
    { title: p.dutiesTitle, body: p.dutiesBody },
    { title: p.lawTitle, body: p.lawBody },
  ] as const;

  return (
    <div className="mx-auto max-w-2xl px-4 py-14 sm:px-5 sm:py-16">
      <p className="text-[11px] tracking-[0.28em] text-citrus uppercase">
        {p.kicker}
      </p>
      <h1 className="serif mt-3 text-4xl text-forest sm:text-5xl">{p.title}</h1>
      <p className="mt-5 text-sm leading-7 text-moss">{p.intro}</p>

      <SellerDisclosure
        locale={locale}
        dictionary={t}
        className="mt-10 rounded-[1.25rem] border border-forest/10 bg-[#fffaf4] px-5 py-6"
      />

      <div className="mt-10 space-y-8 text-sm leading-7 text-forest">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="serif text-2xl text-forest">{section.title}</h2>
            <p className="mt-2 text-moss">{section.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap gap-x-5 gap-y-3 text-sm">
        <Link
          href={`/${locale}/privacy`}
          className="underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.privacy}
        </Link>
        <Link
          href={`/${locale}/payment-policy`}
          className="underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.paymentPolicy}
        </Link>
        <Link
          href={`/${locale}/return-policy`}
          className="underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.returnPolicy}
        </Link>
        <Link
          href={`/${locale}/delivery`}
          className="underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.delivery}
        </Link>
        <Link
          href={`/${locale}/contact`}
          className="underline decoration-citrus/40 underline-offset-4 hover:text-citrus"
        >
          {t.nav.contact}
        </Link>
      </div>
    </div>
  );
}
