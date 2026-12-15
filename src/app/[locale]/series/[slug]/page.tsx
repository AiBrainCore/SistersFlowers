import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata } from "@/lib/seo";
import { getPublishedSeriesBySlug } from "@/features/animation-studio/series-publishing";
import { localizedName, localizedTitle } from "@/features/animation-studio/locale-text";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const series = await getPublishedSeriesBySlug(slug);
  if (!series) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  const title = localizedTitle(locale as Locale, series);
  return buildPageMetadata({
    locale: locale as Locale,
    title: `${title} · ${t.series.seoTitleSuffix}`,
    description: series.synopsisEn || t.series.seoDescription,
    pathWithoutLocale: `/series/${slug}`,
  });
}

export default async function PublicSeriesPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const series = await getPublishedSeriesBySlug(slug);
  if (!series) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  const title = localizedTitle(locale as Locale, series);
  const synopsis =
    locale === "vi" ? series.synopsisVi
      : locale === "ru" ? series.synopsisRu
        : locale === "ko" ? series.synopsisKo
          : locale === "zh" ? series.synopsisZh
            : series.synopsisEn;

  return (
    <div className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(194,71,18,0.18),transparent_60%)]"
      />
      <div className="relative mx-auto max-w-3xl px-4 py-12 sm:px-5 sm:py-16">
        <p className="text-[11px] tracking-[0.28em] text-[#C24712] uppercase">{t.series.kicker}</p>
        <h1 className="serif mt-3 text-4xl text-[#1a1814] sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-[#5C574F]">{synopsis || t.series.intro}</p>

        {series.coverAssetId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="mt-8 w-full max-w-md object-cover"
            src={`/api/series/media/${series.coverAssetId}`}
            alt=""
          />
        ) : null}

        <section className="mt-12">
          <h2 className="text-lg text-[#1a1814]">{t.series.episodes}</h2>
          <ul className="mt-6 space-y-4">
            {series.seasons.flatMap((season) =>
              season.episodes.map((episode) => (
                <li key={episode.id}>
                  <Link
                    href={`/${locale}/series/${slug}/${season.number}/${episode.number}`}
                    className="group block border-b border-[#E8DFD4] pb-4"
                  >
                    <strong className="text-[#1a1814] group-hover:text-[#C24712]">
                      S{String(season.number).padStart(2, "0")}E{String(episode.number).padStart(2, "0")}
                      {" · "}
                      {localizedTitle(locale as Locale, episode)}
                    </strong>
                    <span className="mt-1 block text-sm text-[#5C574F]">
                      {episode.durationTargetSec}s
                      {episode.parts.length ? ` · ${episode.parts.length} ${t.series.parts}` : ""}
                    </span>
                  </Link>
                </li>
              )),
            )}
          </ul>
          {series.seasons.every((season) => season.episodes.length === 0) ? (
            <p className="mt-4 text-sm text-[#5C574F]">{t.series.emptyEpisodes}</p>
          ) : null}
        </section>

        <section className="mt-14">
          <h2 className="text-lg text-[#1a1814]">{t.series.characters}</h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3">
            {series.characters.map((character) => (
              <li key={character.id} className="text-sm text-[#5C574F]">
                <strong className="block text-[#1a1814]">{localizedName(locale as Locale, character)}</strong>
                {character.roleNote}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
