import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { IvoryChat } from "@/components/ivory/IvoryChat";
import { IvoryWelcomePortrait } from "@/components/ivory/IvoryWelcomePortrait";

export const dynamic = "force-dynamic";

export default async function AssistantPage({
  params,
}: PageProps<"/[locale]/assistant">) {
  const { locale: raw } = await params;
  if (!isLocale(raw)) notFound();
  const locale = raw as Locale;
  const { dictionary } = await getStorefrontDictionary(locale);
  const t = dictionary.ivory;

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-[0.9fr_1.1fr] lg:py-16">
      <div>
        <p className="text-[11px] tracking-[0.28em] text-citrus uppercase">
          {t.role}
        </p>
        <h1 className="serif mt-3 max-w-xl text-4xl text-forest sm:text-5xl">
          {t.pageTitle}
        </h1>
        <p className="mt-5 max-w-md text-sm leading-7 text-moss">{t.pageIntro}</p>
        <Link
          href={`/${locale}/shop`}
          className="mt-6 inline-flex min-h-11 items-center border-b border-forest pb-0.5 text-[11px] tracking-[0.14em] uppercase"
        >
          {t.pageFallback}
        </Link>
      </div>

      <div className="overflow-hidden rounded-[1.75rem] border border-forest/10 bg-paper/90 shadow-[0_18px_50px_rgba(36,53,42,0.08)]">
        <div className="flex h-[min(78dvh,720px)] flex-col">
          <IvoryWelcomePortrait locale={locale} />
          <div className="min-h-0 flex-1">
            <IvoryChat locale={locale} dictionary={dictionary} />
          </div>
        </div>
      </div>
    </div>
  );
}
