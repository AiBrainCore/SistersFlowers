import { locales } from "@/i18n/config";
import { listPublishedSeriesCatalog } from "@/features/animation-studio/series-publishing";
import { seoPublicUrl } from "@/lib/seo";

export const revalidate = 3600;

/** Google video sitemap for published Animation Studio episodes only. */
export async function GET() {
  const seriesCatalog = await listPublishedSeriesCatalog().catch(() => []);
  const urls: string[] = [];

  for (const locale of locales) {
    for (const series of seriesCatalog) {
      for (const season of series.seasons) {
        for (const episode of season.episodes) {
          if (!episode.masterVideoAssetId) continue;
          const page = seoPublicUrl(`/${locale}/series/${series.slug}/${season.number}/${episode.number}`);
          const content = seoPublicUrl(`/api/series/media/${episode.masterVideoAssetId}`);
          const thumbId = episode.posterAssetId || episode.thumbnailAssetId;
          const thumbnail = thumbId ? seoPublicUrl(`/api/series/media/${thumbId}`) : "";
          const title = (episode.titleEn || episode.titleVi || "Episode").replace(/]]>/g, "");
          const description = (episode.synopsisEn || episode.synopsisVi || title).replace(/]]>/g, "");
          urls.push(`  <url>
    <loc>${page}</loc>
    <video:video>
      <video:thumbnail_loc>${thumbnail}</video:thumbnail_loc>
      <video:title><![CDATA[${title}]]></video:title>
      <video:description><![CDATA[${description}]]></video:description>
      <video:content_loc>${content}</video:content_loc>
      <video:duration>${Math.max(1, episode.durationTargetSec || 1)}</video:duration>
      <video:family_friendly>yes</video:family_friendly>
    </video:video>
  </url>`);
        }
      }
    }
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${urls.join("\n")}
</urlset>
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
