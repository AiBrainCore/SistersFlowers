import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { holidayDictionaries } from "@/i18n/holidays";
import { formatVnd } from "@/data/products";
import { CitySwitcher } from "@/components/city-switcher";
import { ProductCard } from "@/components/product-card";
import {
  HolidayBreadcrumbs, HolidayCards, HolidayOfferBadge, HolidayPrice, OtherCityLink,
  holidayFocus, holidayOutlineCta, holidayPrimaryCta,
} from "@/components/holidays";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";
import { getHoliday, holidayCity, holidayPath, nextOccurrence, upcomingHolidays, type Holiday } from "@/lib/holidays";
import { holidayFiller, holidayJsonLd, holidayMetadata, loadHolidayViews } from "@/lib/holiday-storefront";
import { getVisitorVotesMap, readVisitorKey } from "@/lib/product-votes";
import { getStorefrontDictionary } from "@/lib/storefront";
import { STUDIO_CONTACTS, studioMapsUrl, studioPrimaryPhone } from "@/lib/studio-contacts";

export const dynamic = "force-dynamic";

const CARD_SIZES =
  "(min-width: 1152px) 266px, (min-width: 1024px) calc((100vw - 88px) / 4), (min-width: 768px) calc((100vw - 72px) / 3), (min-width: 640px) calc((100vw - 56px) / 2), calc((100vw - 44px) / 2)";
const sectionTitle = "text-[clamp(1.5rem,3.2vw,2.25rem)] leading-tight font-semibold tracking-tight text-balance text-forest";

async function load(locale: Locale, holiday: Holiday) {
  const { dictionary, activeCity } = await getStorefrontDictionary(locale);
  const city = holidayCity(activeCity.slug);
  const now = new Date();
  const others = upcomingHolidays(now).filter((item) => item.holiday.slug !== holiday.slug).slice(0, 3);
  const [view, ...more] = await loadHolidayViews([nextOccurrence(holiday, now), ...others], { locale, city, cityId: activeCity.id, now });
  return { dictionary, activeCity, city, view: view!, more };
}

export async function generateMetadata({ params }: PageProps<"/[locale]/holidays/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const holiday = getHoliday(slug);
  if (!isLocale(locale) || !holiday) return {};
  const { view } = await load(locale, holiday);
  return holidayMetadata(locale, { title: view.seoTitle, description: view.seoDescription, path: view.path, image: view.cover });
}

export default async function HolidayPage({ params }: PageProps<"/[locale]/holidays/[slug]">) {
  const { locale, slug } = await params;
  const holiday = getHoliday(slug);
  if (!isLocale(locale) || !holiday) notFound();
  const [{ dictionary: t, activeCity, city, view, more }, delivery, visitorKey] = await Promise.all([
    load(locale, holiday),
    getDeliveryEngineSettings().catch(() => null),
    readVisitorKey(),
  ]);
  const votes = await getVisitorVotesMap(view.products.map((p) => p.id).filter(Boolean) as string[], visitorKey);
  const copy = holidayDictionaries[locale];
  const { ui } = copy;
  const fill = holidayFiller(locale, city);
  const studio = STUDIO_CONTACTS.find((item) => item.slug === city)!;
  const phone = studioPrimaryPhone(studio);
  const address = locale === "vi" ? studio.addressVi : studio.addressEn;
  const values = {
    name: view.name, date: view.longDate, address,
    price: view.summary ? formatVnd(view.summary.price, locale) : "",
  };
  const faq: [string, string][] = [
    ...(view.date ? [[fill(ui.whenQ, values), fill(ui.whenA, values)] as [string, string]] : []),
    view.faq,
    ...(view.summary ? [[fill(ui.priceQ, values), fill(ui.priceA, values)] as [string, string]] : []),
    [fill(ui.deliveryQ, values), fill(ui.deliveryA, values)],
  ];
  const crumbs = [
    { name: ui.home, path: "" },
    { name: t.nav.holidays, path: holidayPath(null, city) },
    { name: view.name, path: view.path },
  ];
  const jsonLd = holidayJsonLd(locale, city, {
    title: view.title, description: view.seoDescription, path: view.path, crumbs,
    image: view.cover, products: view.products, faq,
  });
  const freeDelivery = delivery?.freeDeliveryEnabled
    ? t.delivery.freeWithin
      .replace("{threshold}", formatVnd(delivery.freeDeliveryThresholdVnd, locale))
      .replace("{km}", String(delivery.baseDistanceMeters / 1000))
    : "";

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16 sm:px-5">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <HolidayBreadcrumbs locale={locale} crumbs={crumbs} />
        <CitySwitcher locale={locale} labels={t.location} variant="editorial" />
      </div>

      <header data-holiday-theme={holiday.theme}
        className={`grid overflow-hidden rounded-2xl bg-[var(--h-bg)] text-[var(--h-ink)] ring-1 ring-forest/10 ${view.cover ? "md:grid-cols-[1.1fr_1fr]" : ""}`}>
        <div className="flex min-w-0 flex-col items-start justify-center gap-4 p-5 sm:p-8 lg:p-12">
          {view.date && (
            <p className="rounded-full border border-current px-3 py-1 text-xs font-semibold tracking-wide text-[var(--h-accent)] uppercase">
              <time dateTime={view.date}>{view.longDate}</time> · {view.countdown}
            </p>
          )}
          <h1 className="text-[clamp(1.9rem,4.6vw,3.4rem)] leading-[1.08] font-semibold tracking-tight text-balance [overflow-wrap:anywhere]">{view.title}</h1>
          <p className="max-w-md text-[15px] leading-6 text-[var(--h-muted)] sm:text-base sm:leading-7">{view.intro}</p>
          <HolidayOfferBadge label={view.offer} />
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href="#flowers" className={holidayPrimaryCta}>{ui.choose}</a>
            <HolidayPrice view={view} className="text-lg text-[var(--h-accent)]" />
          </div>
        </div>
        {view.cover && (
          <div className="relative aspect-[16/10] overflow-hidden md:m-3 md:ml-0 md:aspect-auto md:min-h-[400px] md:rounded-xl">
            <Image src={view.cover.src} alt={view.cover.alt} fill preload fetchPriority="high" quality={60}
              sizes="(min-width: 1152px) 520px, (min-width: 768px) 48vw, 100vw" className="object-cover object-[center_38%]" />
          </div>
        )}
      </header>

      <section id="flowers" aria-labelledby="flowers-title" className="scroll-mt-28 pt-10 sm:pt-14">
        <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="flowers-title" className={sectionTitle}>{view.collection}</h2>
          {view.products.length > 0 && <p className="text-sm text-moss">{fill(ui.count, { count: String(view.products.length) })}</p>}
        </div>
        {view.products.length > 0 ? (
          <div className="grid grid-cols-2 [&_h3]:[overflow-wrap:anywhere] gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {view.products.map((product) => (
              <ProductCard key={product.slug} product={product} locale={locale} citySlug={activeCity.slug}
                imageSizes={CARD_SIZES} dictionary={t} myVote={product.id ? votes.get(product.id) ?? null : null} />
            ))}
          </div>
        ) : <p className="text-moss">{ui.empty}</p>}
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link href={`/${locale}/shop?city=${city}${view.products.length ? `&${holiday.shopQuery}` : ""}`} prefetch={false} className={holidayOutlineCta}>{ui.more}</Link>
          <Link href={`/${locale}/custom`} prefetch={false} className={holidayOutlineCta}>{ui.custom}</Link>
        </div>
      </section>

      <section aria-labelledby="guide-title" className="pt-14 sm:pt-20">
        <h2 id="guide-title" className={sectionTitle}>{view.guideTitle}</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {view.guide.map(([heading, body]) => (
            <div key={heading} className="rounded-2xl border-t-4 border-citrus bg-white p-5 sm:p-6">
              <h3 className="text-lg font-semibold text-forest">{heading}</h3>
              <p className="mt-2 text-[15px] leading-6 text-moss">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-10 pt-14 sm:pt-20 lg:grid-cols-[1.4fr_1fr]">
        <section aria-labelledby="faq-title">
          <h2 id="faq-title" className={sectionTitle}>{fill(ui.faqTitle, values)}</h2>
          <div className="mt-5 divide-y divide-forest/10 border-y border-forest/10">
            {faq.map(([question, answer], i) => (
              <details key={question} open={i === 0} className="group">
                <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-semibold text-forest [&::-webkit-details-marker]:hidden ${holidayFocus}`}>
                  <h3>{question}</h3>
                  <span aria-hidden="true" className="text-xl text-citrus group-open:rotate-45 motion-safe:transition-transform">+</span>
                </summary>
                <p className="pb-4 text-[15px] leading-6 text-moss">{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <aside aria-labelledby="studio-title" className="brand-band self-start rounded-2xl p-6 sm:p-8">
          <h2 id="studio-title" className="text-2xl leading-tight font-semibold text-balance">{fill(ui.studioTitle)}</h2>
          <p className="mt-3 text-[15px] leading-6">{copy.city[city]}</p>
          {freeDelivery && <p className="mt-3 text-[15px] leading-6 font-semibold">{freeDelivery}</p>}
          <address className="mt-3 text-sm leading-6 not-italic">Sisters Flowers · {address}</address>
          <div className="mt-5 flex flex-col items-start gap-1 text-sm font-semibold">
            <a href={`tel:+${phone.digits}`} className={`mb-2 inline-flex min-h-11 items-center rounded-full bg-white px-5 text-citrus ${holidayFocus}`}>{ui.call} {phone.display}</a>
            <Link href={`/${locale}/delivery?city=${city}`} prefetch={false} className="inline-flex min-h-11 items-center underline underline-offset-4">{ui.deliveryInfo}</Link>
            <a href={studioMapsUrl(studio)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">{ui.maps}</a>
          </div>
        </aside>
      </div>

      <section aria-labelledby="more-title" className="pt-14 sm:pt-20">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="more-title" className={sectionTitle}>{fill(ui.upcoming)}</h2>
          <Link href={`/${locale}${holidayPath(null, city)}`} prefetch={false} className="inline-flex min-h-11 items-center text-sm font-semibold text-citrus underline underline-offset-4">{ui.allHolidays}</Link>
        </div>
        <HolidayCards views={more} />
        <div className="mt-6"><OtherCityLink locale={locale} city={city} slug={holiday.slug} /></div>
      </section>
    </div>
  );
}
