import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata } from "@/lib/seo";
import {
  WorkshopsMonthCalendar,
  type WorkshopCalendarMarker,
} from "@/components/workshops-month-calendar";
import {
  listPublicArchiveWorkshops,
  listPublicUpcomingWorkshops,
  sessionAvailability,
} from "@/lib/workshops/db";
import {
  cityLabel,
  formatVnd,
  formatWorkshopDate,
  timeLabel,
} from "@/lib/workshops/format";
import {
  pickLocalized,
  sessionCalendarDay,
} from "@/lib/workshops/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/workshops">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.workshops.seoTitle,
    description: t.workshops.seoDescription,
    pathWithoutLocale: "/workshops",
  });
}

function collectMarkers(
  locale: string,
  upcoming: Awaited<ReturnType<typeof listPublicUpcomingWorkshops>>,
  archive: Awaited<ReturnType<typeof listPublicArchiveWorkshops>>,
): WorkshopCalendarMarker[] {
  const markers: WorkshopCalendarMarker[] = [];
  const seen = new Set<string>();

  for (const w of upcoming) {
    const title = pickLocalized(w.title, locale);
    for (const s of w.sessions) {
      const date = sessionCalendarDay(s.sessionDate);
      const key = `${date}:${w.slug}:upcoming`;
      if (seen.has(key)) continue;
      seen.add(key);
      markers.push({ date, kind: "upcoming", slug: w.slug, title });
    }
  }

  for (const w of archive) {
    const title = pickLocalized(w.title, locale);
    for (const s of w.sessions) {
      const date = sessionCalendarDay(s.sessionDate);
      const key = `${date}:${w.slug}:past`;
      if (seen.has(key)) continue;
      seen.add(key);
      markers.push({ date, kind: "past", slug: w.slug, title });
    }
  }

  return markers;
}

export default async function WorkshopsIndexPage({
  params,
}: PageProps<"/[locale]/workshops">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const [upcoming, archive] = await Promise.all([
    listPublicUpcomingWorkshops(),
    listPublicArchiveWorkshops(),
  ]);
  const markers = collectMarkers(locale, upcoming, archive);
  const pastProminent = upcoming.length === 0 && archive.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <p className="text-[11px] tracking-[0.24em] text-citrus uppercase">
        {t.workshops.kicker}
      </p>
      <h1 className="serif mt-2 text-3xl text-forest sm:text-4xl">
        {t.workshops.title}
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-moss">
        {t.workshops.intro}
      </p>

      <div
        className={[
          "mt-8 grid gap-8 lg:items-start",
          pastProminent
            ? "lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.1fr)]"
            : "lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]",
        ].join(" ")}
      >
        <WorkshopsMonthCalendar
          locale={locale as Locale}
          markers={markers}
          labels={{
            title: t.workshops.calendarTitle,
            legendPast: t.workshops.calendarLegendPast,
            legendUpcoming: t.workshops.calendarLegendUpcoming,
            legendToday: t.workshops.calendarLegendToday,
            prevMonth: t.workshops.calendarPrev,
            nextMonth: t.workshops.calendarNext,
            openEvent: t.workshops.viewEvent,
          }}
          className={pastProminent ? "order-1" : "order-1 lg:order-2"}
        />

        <section className={pastProminent ? "order-2" : "order-2 lg:order-1"}>
          <h2 className="text-lg font-medium text-forest">
            {t.workshops.upcoming}
          </h2>
          {upcoming.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-forest/15 bg-white/50 px-4 py-5">
              <p className="text-sm text-moss">{t.workshops.emptyUpcoming}</p>
              {pastProminent ? (
                <p className="mt-2 text-xs leading-5 text-moss/80">
                  {t.workshops.emptyUpcomingHint}
                </p>
              ) : null}
            </div>
          ) : (
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              {await Promise.all(
                upcoming.map(async (w) => {
                  const nextSession = w.sessions[0];
                  const avail = nextSession
                    ? await sessionAvailability(nextSession.id)
                    : null;
                  const price = w.packages[0]?.priceVnd;
                  const partner = w.partners[0]?.name;
                  return (
                    <li key={w.id}>
                      <Link
                        href={`/${locale}/workshops/${w.slug}`}
                        className="glass block overflow-hidden rounded-[1.25rem] transition hover:shadow-md"
                      >
                        <div className="relative aspect-[4/3] bg-cream">
                          {w.coverImage ? (
                            <Image
                              src={w.coverImage}
                              alt={
                                pickLocalized(w.coverAlt, locale) ||
                                pickLocalized(w.title, locale)
                              }
                              fill
                              className="object-cover"
                              sizes="(max-width:768px) 100vw, 40vw"
                            />
                          ) : null}
                        </div>
                        <div className="p-4">
                          <h3 className="serif text-xl text-forest">
                            {pickLocalized(w.title, locale)}
                          </h3>
                          <p className="mt-1 line-clamp-2 text-sm text-moss">
                            {pickLocalized(w.excerpt, locale)}
                          </p>
                          <p className="mt-2 text-xs text-moss">
                            {cityLabel(w.citySlug, locale as Locale)}
                            {partner ? ` · ${partner}` : ""}
                          </p>
                          {nextSession ? (
                            <p className="mt-1 text-xs text-forest/80">
                              {formatWorkshopDate(
                                nextSession.sessionDate,
                                locale as Locale,
                              )}{" "}
                              ·{" "}
                              {timeLabel(
                                nextSession.startTime,
                                locale as Locale,
                                {
                                  timeTbd: t.workshops.timeTbd,
                                },
                              )}
                            </p>
                          ) : null}
                          <p className="mt-2 text-sm font-semibold text-citrus">
                            {price != null
                              ? `${t.workshops.fromPrice} ${formatVnd(price, locale as Locale)}`
                              : t.workshops.pricePending}
                          </p>
                          <p className="mt-1 text-xs text-moss">
                            {w.status === "sold_out"
                              ? t.workshops.soldOut
                              : w.status === "closed"
                                ? t.workshops.registrationClosed
                                : avail
                                  ? t.workshops.seatsLeft.replace(
                                      "{count}",
                                      String(avail.remaining),
                                    )
                                  : null}
                          </p>
                          <span className="mt-3 inline-flex text-[11px] tracking-[0.14em] text-citrus uppercase">
                            {t.workshops.viewEvent}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                }),
              )}
            </ul>
          )}
        </section>
      </div>

      <section className={pastProminent ? "mt-10" : "mt-14"}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-medium text-forest">
            {t.workshops.archive}
          </h2>
          {pastProminent ? (
            <p className="max-w-md text-xs leading-5 text-moss">
              {t.workshops.archiveFeaturedHint}
            </p>
          ) : null}
        </div>
        {archive.length === 0 ? (
          <p className="mt-3 text-sm text-moss">{t.workshops.emptyArchive}</p>
        ) : pastProminent ? (
          <ul className="mt-5 grid gap-5 sm:grid-cols-2">
            {archive.map((w) => {
              const session = w.sessions[0];
              return (
                <li key={w.id}>
                  <Link
                    href={`/${locale}/workshops/${w.slug}`}
                    className="group glass block overflow-hidden rounded-[1.35rem] transition hover:shadow-md"
                  >
                    <div className="relative aspect-[4/3] bg-cream">
                      {w.coverImage ? (
                        <Image
                          src={w.coverImage}
                          alt={
                            pickLocalized(w.coverAlt, locale) ||
                            pickLocalized(w.title, locale)
                          }
                          fill
                          className="object-cover motion-safe:transition motion-safe:duration-500 motion-safe:group-hover:scale-[1.02]"
                          sizes="(max-width:768px) 100vw, 45vw"
                        />
                      ) : null}
                    </div>
                    <div className="p-5">
                      <h3 className="serif text-2xl text-forest">
                        {pickLocalized(w.title, locale)}
                      </h3>
                      <p className="mt-2 line-clamp-3 text-sm leading-6 text-moss">
                        {pickLocalized(w.excerpt, locale)}
                      </p>
                      <p className="mt-3 text-xs text-moss">
                        {cityLabel(w.citySlug, locale as Locale)}
                        {session
                          ? ` · ${formatWorkshopDate(session.sessionDate, locale as Locale)}`
                          : ""}
                      </p>
                      <span className="mt-4 inline-flex text-[11px] tracking-[0.14em] text-citrus uppercase">
                        {t.workshops.viewEvent}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {archive.map((w) => {
              const session = w.sessions[0];
              return (
                <li key={w.id}>
                  <Link
                    href={`/${locale}/workshops/${w.slug}`}
                    className="group flex h-full flex-col overflow-hidden rounded-[1.25rem] border border-forest/10 bg-white/75 transition hover:shadow-md"
                  >
                    <div className="relative aspect-[16/11] bg-cream">
                      {w.coverImage ? (
                        <Image
                          src={w.coverImage}
                          alt={
                            pickLocalized(w.coverAlt, locale) ||
                            pickLocalized(w.title, locale)
                          }
                          fill
                          className="object-cover"
                          sizes="(max-width:768px) 100vw, 33vw"
                        />
                      ) : null}
                    </div>
                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="serif text-lg text-forest">
                        {pickLocalized(w.title, locale)}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-moss">
                        {pickLocalized(w.excerpt, locale)}
                      </p>
                      {session ? (
                        <p className="mt-auto pt-3 text-xs text-moss">
                          {formatWorkshopDate(
                            session.sessionDate,
                            locale as Locale,
                          )}
                        </p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
