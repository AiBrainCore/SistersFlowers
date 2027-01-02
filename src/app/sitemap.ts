import type { MetadataRoute } from "next";
import { locales, type Locale } from "@/i18n/config";
import { prisma } from "@/lib/db";
import { listPublishedJournalPosts } from "@/lib/journal";
import { shopHubPathsWithStock } from "@/lib/shop-hubs";
import { seoPublicUrl } from "@/lib/seo";
import { holidaySitemapPaths } from "@/lib/holidays";
import {
  listPublicArchiveWorkshops,
  listPublicUpcomingWorkshops,
} from "@/lib/workshops/db";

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
  ...holidaySitemapPaths().map((path) => ({ path, changeFrequency: "weekly" as const, priority: 0.8 })),
  { path: "/custom", changeFrequency: "weekly", priority: 0.75 },
  { path: "/weddings", changeFrequency: "weekly", priority: 0.75 },
  { path: "/hotels", changeFrequency: "weekly", priority: 0.7 },
  { path: "/delivery", changeFrequency: "weekly", priority: 0.8 },
  { path: "/delivery?city=danang", changeFrequency: "weekly", priority: 0.8 },
  { path: "/delivery?city=dalat", changeFrequency: "weekly", priority: 0.8 },
  { path: "/about", changeFrequency: "monthly", priority: 0.6 },
  { path: "/journal", changeFrequency: "weekly", priority: 0.7 },
  { path: "/workshops", changeFrequency: "weekly", priority: 0.75 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.65 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/payment-policy", changeFrequency: "yearly", priority: 0.3 },
  { path: "/return-policy", changeFrequency: "yearly", priority: 0.4 },
];

/**
 * Next's sitemap XML serializer interpolates loc, alternate href and image
 * URLs verbatim. Escape at this boundary only: canonical/HTML/catalog URLs
 * remain ordinary URLs (the XML parser decodes &amp; back to &).
 */
function sitemapXmlUrl(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&apos;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
}

function languageAlternates(pathWithoutLocale: string) {
  const languages: Record<string, string> = {};
  for (const locale of locales) {
    // Match buildPageMetadata / Google: zh-CN for Simplified Chinese.
    const hrefLang = locale === "zh" ? "zh-CN" : locale;
    languages[hrefLang] = sitemapXmlUrl(seoPublicUrl(`/${locale}${pathWithoutLocale}`));
  }
  // Prefer Vietnamese as default market for x-default.
  languages["x-default"] = sitemapXmlUrl(seoPublicUrl(`/vi${pathWithoutLocale}`));
  return languages;
}

function entry(opts: {
  pathWithoutLocale: string;
  locale: string;
  lastModified?: Date;
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]["changeFrequency"]>;
  priority: number;
  images?: string[];
}): MetadataRoute.Sitemap[number] {
  const path = opts.pathWithoutLocale;
  return {
    url: sitemapXmlUrl(seoPublicUrl(`/${opts.locale}${path}`)),
    ...(opts.lastModified ? { lastModified: opts.lastModified } : {}),
    changeFrequency: opts.changeFrequency,
    priority: opts.priority,
    alternates: {
      languages: languageAlternates(path),
    },
    ...(opts.images?.length ? { images: opts.images.map(sitemapXmlUrl) } : {}),
  };
}

function absoluteImage(src: string | undefined | null) {
  if (!src?.trim()) return undefined;
  if (src.startsWith("http://") || src.startsWith("https://")) return src;
  return seoPublicUrl(src.startsWith("/") ? src : `/${src}`);
}

function listSitemapProducts() {
  // This is a read of the published catalog, not a storefront search.
  return prisma.product.findMany({
    where: { published: true, slug: { not: "" } },
    select: {
      slug: true, image: true, updatedAt: true, productType: true,
      cityStock: { select: { available: true, city: { select: { slug: true } } } },
      categories: { select: { category: { select: { slug: true, active: true } } } },
      attributes: { select: { attribute: { select: { slug: true, kind: true } } } },
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { slug: "asc" }],
  });
}

function appendLocalePages(
  pages: MetadataRoute.Sitemap,
  locale: Locale,
  products: Awaited<ReturnType<typeof listSitemapProducts>>,
  hubPaths: string[],
  posts: Awaited<ReturnType<typeof listPublishedJournalPosts>>,
  workshops: Array<
    | Awaited<ReturnType<typeof listPublicUpcomingWorkshops>>[number]
    | Awaited<ReturnType<typeof listPublicArchiveWorkshops>>[number]
  >,
) {
  // Static pages and catalog hubs have no reliable content timestamp.
  // Omit lastmod rather than claiming they changed whenever ISR regenerates.
  for (const item of staticPaths) {
    pages.push(
      entry({
        locale,
        pathWithoutLocale: item.path,
        changeFrequency: item.changeFrequency,
        priority: item.priority,
      }),
    );
  }

  for (const pathWithoutLocale of hubPaths) {
    pages.push(
      entry({
        locale,
        pathWithoutLocale,
        changeFrequency: "daily",
        priority: pathWithoutLocale.includes("city=") ? 0.9 : 0.85,
      }),
    );
  }

  for (const product of products) {
    const image = absoluteImage(product.image);
    pages.push(
      entry({
        locale,
        pathWithoutLocale: `/shop/${product.slug}`,
        lastModified: product.updatedAt,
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
        lastModified: post.updatedAt || undefined,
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
        lastModified: workshop.updatedAt || workshop.publishedAt || undefined,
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
  // Products are critical: let a failed query abort generation so ISR retains
  // the last sitemap and a failed sidecar build does not replace the live build.
  const [products, posts, upcomingWorkshops, archiveWorkshops] =
    await Promise.all([
      listSitemapProducts(),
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
    ]);
  const workshops = [...upcomingWorkshops, ...archiveWorkshops];
  const pages: MetadataRoute.Sitemap = [];

  const hubPaths = shopHubPathsWithStock(products);
  for (const locale of locales) {
    appendLocalePages(pages, locale, products, hubPaths, posts, workshops);
  }

  return pages;
}
