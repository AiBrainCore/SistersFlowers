import type { MetadataRoute } from "next";
import { locales, type Locale } from "@/i18n/config";
import { listPublishedJournalPosts } from "@/lib/journal";
import { PRODUCT_TYPES } from "@/lib/product-types";
import { listPublishedProducts } from "@/lib/products";
import { seoPublicUrl } from "@/lib/seo";
import {
  listPublicArchiveWorkshops,
  listPublicUpcomingWorkshops,
} from "@/lib/workshops/db";
import { listPublishedSeriesCatalog } from "@/features/animation-studio/series-publishing";

/** Keep sitemap fresh for Search Console without full rebuild. */
export const revalidate = 3600;

/**
 * Single root `/sitemap.xml` for robots.txt + Google Search Console.
 *
 * Do NOT use `generateSitemaps()` here: Next only emits `/sitemap/[id].xml`
 * and leaves `/sitemap.xml` as 404 — which is exactly what GSC reported.
 * URL count stays well under Google’s 50k limit.
 */

/**
 * Indexable marketing + catalog URLs only.
 * Skip account/checkout/admin/tools that should not compete in search.
 */
const staticPaths: {
  path: string;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
}[] = [
  { path: "", changeFrequency: "daily", priority: 1 },
  { path: "/shop", changeFrequency: "daily", priority: 0.95 },
  { path: "/custom", changeFrequency: "weekly", priority: 0.75 },
  { path: "/weddings", changeFrequency: "weekly", priority: 0.75 },
  { path: "/hotels", changeFrequency: "weekly", priority: 0.7 },
  { path: "/delivery", changeFrequency: "weekly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.6 },
  { path: "/journal", changeFrequency: "weekly", priority: 0.7 },
  { path: "/workshops", changeFrequency: "weekly", priority: 0.75 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.65 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/payment-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/return-policy", changeFrequency: "yearly", priority: 0.4 },
  { path: "/series", changeFrequency: "weekly", priority: 0.7 },
];

function languageAlternates(pathWithoutLocale: string) {
  const languages: Record<string, string> = {};
  for (const locale of locales) {
    // Match buildPageMetadata / Google: zh-CN for Simplified Chinese.
    const hrefLang = locale === "zh" ? "zh-CN" : locale;
    languages[hrefLang] = seoPublicUrl(`/${locale}${pathWithoutLocale}`);
  }
  // Prefer Vietnamese as default market for x-default.
  languages["x-default"] = seoPublicUrl(`/vi${pathWithoutLocale}`);
  return languages;
}

function entry(opts: {
  pathWithoutLocale: string;
  locale: string;
  lastModified: Date;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
  images?: string[];
}): MetadataRoute.Sitemap[number] {
  const path = opts.pathWithoutLocale;
  return {
    url: seoPublicUrl(`/${opts.locale}${path}`),
    lastModified: opts.lastModified,
    changeFrequency: opts.changeFrequency,
    priority: opts.priority,
    alternates: {
      languages: languageAlternates(path),
    },
    ...(opts.images?.length ? { images: opts.images } : {}),
  };
}

function absoluteImage(src: string | undefined | null) {
  if (!src?.trim()) return undefined;
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return seoPublicUrl(src.startsWith("/") ? src : `/${src}`);
}

function appendLocalePages(
  pages: MetadataRoute.Sitemap,
  locale: Locale,
  products: Awaited<ReturnType<typeof listPublishedProducts>>,
  posts: Awaited<ReturnType<typeof listPublishedJournalPosts>>,
  workshops: Array<
    | Awaited<ReturnType<typeof listPublicUpcomingWorkshops>>[number]
    | Awaited<ReturnType<typeof listPublicArchiveWorkshops>>[number]
  >,
  now: Date,
) {
  for (const item of staticPaths) {
    pages.push(
      entry({
        locale,
        pathWithoutLocale: item.path,
        lastModified: now,
        changeFrequency: item.changeFrequency,
        priority: item.priority,
      }),
    );
  }

  // Product-type hubs (canonical shop page accepts ?type=).
  for (const type of PRODUCT_TYPES) {
    pages.push(
      entry({
        locale,
        pathWithoutLocale: `/shop?type=${type.slug}`,
        lastModified: now,
        changeFrequency: "daily",
        priority: 0.85,
      }),
    );
  }

  for (const product of products) {
    if (!product.slug || product.published === false) continue;
    const image = absoluteImage(product.image);
    const lastModified = product.updatedAt || product.createdAt || now;
    pages.push(
      entry({
        locale,
        pathWithoutLocale: `/shop/${product.slug}`,
        lastModified,
        changeFrequency: "weekly",
        priority: 0.8,
        images: image ? [image] : undefined,
      }),
    );
  }

  for (const post of posts) {
    if (!post.slug) continue;
    pages.push(
      entry({
        locale,
        pathWithoutLocale: `/journal/${post.slug}`,
        lastModified: post.updatedAt || now,
        changeFrequency: "monthly",
        priority: 0.65,
      }),
    );
  }

  for (const workshop of workshops) {
    if (!workshop.slug) continue;
    pages.push(
      entry({
        locale,
        pathWithoutLocale: `/workshops/${workshop.slug}`,
        lastModified: workshop.updatedAt || workshop.publishedAt || now,
        changeFrequency: "weekly",
        priority: 0.7,
        images: absoluteImage(workshop.coverImage)
          ? [absoluteImage(workshop.coverImage)!]
          : undefined,
      }),
    );
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Each query is isolated: a Prisma pool timeout (P2024) during deploy must
  // not fail the whole `next build` — better a thinner sitemap than a stuck release.
  const [products, posts, upcomingWorkshops, archiveWorkshops, seriesCatalog] =
    await Promise.all([
      listPublishedProducts().catch((err) => {
        console.error("sitemap: products failed", err);
        return [];
      }),
      listPublishedJournalPosts().catch((err) => {
        console.error("sitemap: journal failed", err);
        return [];
      }),
      listPublicUpcomingWorkshops().catch((err) => {
        console.error("sitemap: upcoming workshops failed", err);
        return [];
      }),
      listPublicArchiveWorkshops().catch((err) => {
        console.error("sitemap: archive workshops failed", err);
        return [];
      }),
      listPublishedSeriesCatalog().catch((err) => {
        console.error("sitemap: series catalog failed", err);
        return [];
      }),
    ]);
  const workshops = [...upcomingWorkshops, ...archiveWorkshops];
  const now = new Date();
  const pages: MetadataRoute.Sitemap = [];

  for (const locale of locales) {
    appendLocalePages(pages, locale, products, posts, workshops, now);
    for (const series of seriesCatalog) {
      pages.push(
        entry({
          locale,
          pathWithoutLocale: `/series/${series.slug}`,
          lastModified: series.updatedAt || now,
          changeFrequency: "weekly",
          priority: 0.75,
        }),
      );
      for (const season of series.seasons) {
        for (const episode of season.episodes) {
          pages.push(
            entry({
              locale,
              pathWithoutLocale: `/series/${series.slug}/${season.number}/${episode.number}`,
              lastModified: episode.updatedAt || episode.publishedAt || now,
              changeFrequency: "weekly",
              priority: 0.8,
              images: episode.thumbnailAssetId || episode.posterAssetId
                ? [seoPublicUrl(`/api/series/media/${episode.posterAssetId || episode.thumbnailAssetId}`)]
                : undefined,
            }),
          );
        }
      }
    }
  }

  return pages;
}
