import Image from "next/image";
import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { holidayDictionaries } from "@/i18n/holidays";
import { CITY_LOCALE_NAMES } from "@/lib/city-display";
import type { CityQuerySlug } from "@/lib/city-slugs";
import { fillHolidayCopy, holidayPath, type HolidaySlug } from "@/lib/holidays";
import type { HolidayView } from "@/lib/holiday-storefront";

export const holidayFocus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";
export const holidayPrimaryCta = `inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--h-cta)] px-6 py-2 text-center text-sm font-semibold text-[var(--h-cta-ink)] transition hover:brightness-110 ${holidayFocus}`;
export const holidayOutlineCta = `inline-flex min-h-11 items-center justify-center rounded-full border border-citrus/50 px-5 py-2 text-center text-sm font-semibold text-citrus transition hover:bg-citrus hover:text-white ${holidayFocus}`;

export function HolidayBreadcrumbs({ locale, crumbs }: { locale: Locale; crumbs: { name: string; path: string }[] }) {
  return (
    <nav aria-label={holidayDictionaries[locale].ui.breadcrumb} className="text-[13px] text-moss">
      <ol className="flex flex-wrap items-center gap-x-2">
        {crumbs.map((crumb, i) => (
          <li key={crumb.path} className="flex min-h-11 items-center gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {i === crumbs.length - 1
              ? <span aria-current="page" className="text-forest">{crumb.name}</span>
              : <Link href={`/${locale}${crumb.path}`} prefetch={false} className="inline-flex min-h-11 items-center hover:text-citrus">{crumb.name}</Link>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function HolidayPrice({ view, className = "" }: { view: HolidayView; className?: string }) {
  if (!view.priceLabel) return null;
  return (
    <p className={`font-semibold ${className}`}>
      {view.compareAtLabel && <s className="mr-1.5 font-normal opacity-70">{view.compareAtLabel}</s>}
      {view.priceLabel}
    </p>
  );
}

export function HolidayOfferBadge({ label }: { label: string }) {
  if (!label) return null;
  return <p className="inline-block rounded-full bg-forest px-3 py-1 text-xs font-semibold text-white">{label}</p>;
}

export function HolidayCards({ views, locale, detailed = false }: { views: HolidayView[]; locale: Locale; detailed?: boolean }) {
  const Heading = detailed ? "h2" : "h3";
  return (
    <ul className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${detailed ? "lg:gap-6" : ""}`}>
      {views.map((view, i) => (
        <li key={view.holiday.slug}>
          <Link href={view.href} prefetch={false} data-holiday-theme={view.holiday.theme}
            className={`group flex h-full overflow-hidden rounded-2xl bg-[var(--h-bg)] text-[var(--h-ink)] ring-1 ring-forest/10 transition lg:motion-safe:hover:-translate-y-1 ${holidayFocus} ${detailed ? "flex-col" : ""}`}>
            {view.cover && (
              <span className={`relative block shrink-0 overflow-hidden ${detailed ? "aspect-[4/3]" : "w-28 sm:w-32"}`}>
                <Image src={view.cover.src} alt={view.cover.alt} fill quality={detailed ? 60 : 50}
                  sizes={detailed ? "(min-width: 1152px) 360px, (min-width: 640px) 50vw, 100vw" : "128px"}
                  loading={detailed && i < 2 ? "eager" : "lazy"}
                  fetchPriority={detailed && i === 0 ? "high" : undefined}
                  className="object-cover object-[center_38%] lg:motion-safe:transition-transform lg:motion-safe:duration-500 lg:motion-safe:group-hover:scale-105" />
              </span>
            )}
            <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${detailed ? "p-5" : "justify-center p-4"}`}>
              {view.date && (
                <p className="text-xs font-semibold tracking-wide text-[var(--h-accent)] uppercase">
                  <time dateTime={view.date}>{detailed ? view.longDate : view.shortDate}</time>
                  {detailed && <> · {view.countdown}</>}
                </p>
              )}
              <Heading className={`leading-tight font-semibold text-balance ${detailed ? "text-2xl" : "text-base"}`}>
                {detailed ? view.title : view.name}
              </Heading>
              {detailed && <p className="text-sm leading-6 text-[var(--h-muted)]">{view.banner}</p>}
              {view.offer && <div><HolidayOfferBadge label={view.offer} /></div>}
              <div className={`flex flex-wrap items-center justify-between gap-2 ${detailed ? "mt-auto pt-3" : ""}`}>
                <HolidayPrice view={view} className="text-sm text-[var(--h-accent)]" />
                {detailed && <span className="text-sm font-semibold underline underline-offset-4">{view.cta}</span>}
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Crawlable link between the two city versions of the same page. */
export function OtherCityLink({ locale, city, slug }: { locale: Locale; city: CityQuerySlug; slug: HolidaySlug | null }) {
  const other: CityQuerySlug = city === "danang" ? "dalat" : "danang";
  const otherName = locale === "ru" ? fillHolidayCopy("{inCity}", locale, other) : CITY_LOCALE_NAMES[other]![locale]!;
  return (
    // A full navigation lets middleware store the new city before the layout renders.
    <a href={`/${locale}${holidayPath(slug, other)}`}
      className="inline-flex min-h-11 items-center text-sm text-moss underline underline-offset-4 hover:text-citrus">
      {fillHolidayCopy(holidayDictionaries[locale].ui.otherCity, locale, city, { other: otherName })}
    </a>
  );
}
