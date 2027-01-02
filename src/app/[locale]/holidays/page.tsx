import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale } from "@/i18n/config";
import { holidayDictionaries } from "@/i18n/holidays";
import { CitySwitcher } from "@/components/city-switcher";
import { HolidayBreadcrumbs, HolidayCards, OtherCityLink } from "@/components/holidays";
import { holidayCity, holidayPath, upcomingHolidays } from "@/lib/holidays";
import { holidayFiller, holidayJsonLd, holidayMetadata, loadHolidayViews } from "@/lib/holiday-storefront";
import { getStorefrontDictionary } from "@/lib/storefront";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[locale]/holidays">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { activeCity } = await getStorefrontDictionary(locale);
  const city = holidayCity(activeCity.slug);
  const { ui } = holidayDictionaries[locale];
  const fill = holidayFiller(locale, city);
  return holidayMetadata(locale, { title: fill(ui.indexSeoTitle), description: fill(ui.indexDescription), path: holidayPath(null, city) });
}

export default async function HolidaysPage({ params }: PageProps<"/[locale]/holidays">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t, activeCity } = await getStorefrontDictionary(locale);
  const city = holidayCity(activeCity.slug);
  const { ui } = holidayDictionaries[locale];
  const fill = holidayFiller(locale, city);
  const now = new Date();
  const views = await loadHolidayViews(upcomingHolidays(now), { locale, city, cityId: activeCity.id, now });
  const path = holidayPath(null, city);
  const title = fill(ui.indexTitle);
  const crumbs = [{ name: ui.home, path: "" }, { name: t.nav.holidays, path }];
  const jsonLd = holidayJsonLd(locale, city, {
    title, description: fill(ui.indexDescription), path, crumbs,
    links: views.map((view) => ({ name: view.title, path: view.path })),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16 sm:px-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <HolidayBreadcrumbs locale={locale} crumbs={crumbs} />
        <CitySwitcher locale={locale} labels={t.location} variant="editorial" />
      </div>
      <header className="mt-4 mb-8 max-w-2xl">
        <h1 className="text-[clamp(2rem,5vw,3.25rem)] leading-[1.08] font-semibold tracking-tight text-balance text-forest">{title}</h1>
        <p className="mt-3 text-base leading-7 text-moss">{fill(ui.indexIntro)}</p>
      </header>
      <HolidayCards views={views} locale={locale} detailed />
      <div className="mt-8"><OtherCityLink locale={locale} city={city} slug={null} /></div>
    </div>
  );
}
