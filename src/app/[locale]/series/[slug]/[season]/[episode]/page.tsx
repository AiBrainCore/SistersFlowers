import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { buildPageMetadata, seoPublicUrl } from "@/lib/seo";
import { getPublishedEpisode } from "@/features/animation-studio/series-publishing";
import { localizedTitle } from "@/features/animation-studio/locale-text";

export const dynamic = "force-dynamic";

function localizedSynopsis(locale: Locale, episode: {
  synopsisEn: string;
  synopsisVi: string;
  synopsisRu: string;
  synopsisKo: string;
  synopsisZh: string;
}) {
  const map: Record<Locale, string> = {
    en: episode.synopsisEn,
    vi: episode.synopsisVi,
    ru: episode.synopsisRu,
    ko: episode.synopsisKo,
    zh: episode.synopsisZh,
  };
  return map[locale] || episode.synopsisEn || episode.synopsisVi || "";
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string; season: string; episode: string }>;
}): Promise<Metadata> {
  const { locale, slug, season, episode } = await params;
  if (!isLocale(locale)) return {};
  const seasonNumber = Number(season);
  const episodeNumber = Number(episode);
  if (!Number.isInteger(seasonNumber) || !Number.isInteger(episodeNumber)) return {};
  const row = await getPublishedEpisode(slug, seasonNumber, episodeNumber);
  if (!row) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  const title = localizedTitle(locale as Locale, row.episode);
  const description = localizedSynopsis(locale as Locale, row.episode) || t.series.seoDescription;
  const pathWithoutLocale = `/series/${slug}/${seasonNumber}/${episodeNumber}`;
  const thumbId = row.episode.posterAssetId || row.episode.thumbnailAssetId;
  const meta = buildPageMetadata({
    locale: locale as Locale,
    title: `${title} · ${t.series.seoTitleSuffix}`,
    description,
    pathWithoutLocale,
  });
  if (thumbId) {
    const thumbUrl = seoPublicUrl(`/api/series/media/${thumbId}`);
    meta.openGraph = {
      ...meta.openGraph,
      type: "video.other",
      images: [{ url: thumbUrl, alt: title }],
    };
    meta.twitter = {
      ...meta.twitter,
      images: [thumbUrl],
    };
  }
  return meta;
}

export default async function PublicEpisodePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string; season: string; episode: string }>;
}) {
  const { locale, slug, season, episode } = await params;
  if (!isLocale(locale)) notFound();
  const seasonNumber = Number(season);
  const episodeNumber = Number(episode);
  if (!Number.isInteger(seasonNumber) || !Number.isInteger(episodeNumber)) notFound();
  const row = await getPublishedEpisode(slug, seasonNumber, episodeNumber);
  if (!row) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  const title = localizedTitle(locale as Locale, row.episode);
  const seriesTitle = localizedTitle(locale as Locale, row.series);
  const synopsis = localizedSynopsis(locale as Locale, row.episode);
  const playlist = row.series.seasons.flatMap((seasonRow) =>
    seasonRow.episodes.map((item) => ({ seasonNumber: seasonRow.number, episode: item })),
  );
  const currentIndex = playlist.findIndex(
    (item) => item.seasonNumber === seasonNumber && item.episode.number === episodeNumber,
  );
  const next = currentIndex >= 0 ? playlist[currentIndex + 1] : undefined;
  const pathWithoutLocale = `/series/${slug}/${seasonNumber}/${episodeNumber}`;
  const pageUrl = seoPublicUrl(`/${locale}${pathWithoutLocale}`);
  const contentUrl = row.episode.masterVideoAssetId
    ? seoPublicUrl(`/api/series/media/${row.episode.masterVideoAssetId}`)
    : undefined;
  const thumbnailUrl = (row.episode.posterAssetId || row.episode.thumbnailAssetId)
    ? seoPublicUrl(`/api/series/media/${row.episode.posterAssetId || row.episode.thumbnailAssetId}`)
    : undefined;

  const videoObject = contentUrl
    ? {
        "@context": "https://schema.org",
        "@type": "VideoObject",
        name: title,
        description: synopsis || title,
        thumbnailUrl: thumbnailUrl ? [thumbnailUrl] : undefined,
        contentUrl,
        embedUrl: pageUrl,
        uploadDate: row.episode.publishedAt?.toISOString(),
        duration: `PT${Math.max(1, row.episode.durationTargetSec)}S`,
        inLanguage: row.episode.primaryLocale || "vi",
        isFamilyFriendly: true,
      }
    : null;

  return (
    <div className="relative mx-auto max-w-3xl px-4 py-10 sm:px-5 sm:py-14">
      {videoObject ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(videoObject) }}
        />
      ) : null}
      <p className="text-sm text-[#5C574F]">
        <Link href={`/${locale}/series/${slug}`} className="text-[#C24712] hover:underline">
          {seriesTitle}
        </Link>
        {" / "}
        S{String(seasonNumber).padStart(2, "0")}E{String(episodeNumber).padStart(2, "0")}
      </p>
      <h1 className="serif mt-3 text-3xl text-[#1a1814] sm:text-4xl">{title}</h1>
      <p className="mt-3 text-sm text-[#5C574F]">
        {row.episode.durationTargetSec}s · {t.series.fullEpisode}
      </p>
      {synopsis ? <p className="mt-4 text-base leading-relaxed text-[#5C574F]">{synopsis}</p> : null}

      {row.episode.masterVideoAssetId ? (
        <div className="mt-8 overflow-hidden bg-black">
          <video
            className="mx-auto max-h-[80vh] w-full object-contain"
            style={{ aspectRatio: "9 / 16" }}
            controls
            playsInline
            poster={thumbnailUrl}
            src={`/api/series/media/${row.episode.masterVideoAssetId}`}
          >
            {/* V17+ masters: do not attach unverified/legacy subtitle tracks. */}
          </video>
        </div>
      ) : null}

      {row.episode.parts.length ? (
        <section className="mt-10">
          <h2 className="text-lg text-[#1a1814]">{t.series.parts}</h2>
          <ul className="mt-4 space-y-6">
            {row.episode.parts.map((part) => (
              <li key={part.id}>
                <p className="text-sm text-[#5C574F]">
                  {localizedTitle(locale as Locale, part) || `${t.series.part} ${part.number}`}
                  {" · "}
                  {part.durationSec}s
                </p>
                {part.videoAssetId ? (
                  <video
                    className="mt-2 w-full bg-black object-contain"
                    controls
                    playsInline
                    src={`/api/series/media/${part.videoAssetId}`}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-10 flex flex-wrap gap-4 text-sm">
        <Link href={`/${locale}/series/${slug}`} className="text-[#C24712] hover:underline">
          {t.series.backToSeries}
        </Link>
        {next ? (
          <Link
            href={`/${locale}/series/${slug}/${next.seasonNumber}/${next.episode.number}`}
            className="text-[#C24712] hover:underline"
          >
            {t.series.nextEpisode}: {localizedTitle(locale as Locale, next.episode)}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
