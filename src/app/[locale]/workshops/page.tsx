import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata } from "@/lib/seo";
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
import { pickLocalized } from "@/lib/workshops/types";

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

      <section className="mt-10">
        <h2 className="text-lg font-medium text-forest">
          {t.workshops.upcoming}
        </h2>
        {upcoming.length === 0 ? (
          <p className="mt-3 text-sm text-moss">{t.workshops.emptyUpcoming}</p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                            alt={pickLocalized(w.coverAlt, locale) || pickLocalized(w.title, locale)}
                            fill
                            className="object-cover"
                            sizes="(max-width:768px) 100vw, 33vw"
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
                            {timeLabel(nextSession.startTime, locale as Locale, {
                              timeTbd: t.workshops.timeTbd,
                            })}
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

      <section className="mt-14">
        <h2 className="text-lg font-medium text-forest">
          {t.workshops.archive}
        </h2>
        {archive.length === 0 ? (
          <p className="mt-3 text-sm text-moss">{t.workshops.emptyArchive}</p>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {archive.map((w) => (
              <li key={w.id}>
                <Link
                  href={`/${locale}/workshops/${w.slug}`}
                  className="flex gap-3 rounded-2xl border border-forest/10 bg-white/70 p-3"
                >
                  <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-cream">
                    {w.coverImage ? (
                      <Image
                        src={w.coverImage}
                        alt=""
                        fill
                        className="object-cover"
                        sizes="96px"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-medium text-forest">
                      {pickLocalized(w.title, locale)}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-moss">
                      {pickLocalized(w.excerpt, locale)}
                    </p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
