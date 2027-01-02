import type { Metadata } from "next";
import { localeHtmlLang, type Locale } from "@/i18n/config";
import { holidayDictionaries } from "@/i18n/holidays";
import { formatVnd, type Product } from "@/data/products";
import { attachPromosToProducts } from "@/lib/attach-promotions";
import type { CityQuerySlug } from "@/lib/city-slugs";
import {
  activeHolidayOffer, citySafeText, fillHolidayCopy, formatHolidayDate, holidayPath,
  summarizeHolidayPrices, uniqueAlts, type HolidayOccurrence,
} from "@/lib/holidays";
import type { HomeHeroSlideData } from "@/lib/homepage-hero";
import { pickLocaleText } from "@/lib/locale-text";
import { getNetworkListPrice } from "@/lib/network-pricing";
import { listHolidayCatalog } from "@/lib/products";
import { listActivePromotions } from "@/lib/promotions";
import { applyPercentOff } from "@/lib/promotions-core";
import { averageFromSums } from "@/lib/product-votes";
import { BRAND_ENTITY_IDS, buildPageMetadata, seoPublicUrl, shopCatalogJsonLd } from "@/lib/seo";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";

export function holidayFiller(locale: Locale, city: CityQuerySlug) {
  return (text: string, values?: Record<string, string>) => fillHolidayCopy(text, locale, city, values);
}

export function holidayProductPrice(product: Product) {
  const list = getNetworkListPrice(product);
  const price = product.promoPercentOff && product.promoPercentOff > 0
    ? applyPercentOff(list, product.promoPercentOff).price
    : list;
  return { list, price };
}

export async function loadHolidayViews(
  occurrences: HolidayOccurrence[],
  { locale, city, cityId, now }: { locale: Locale; city: CityQuerySlug; cityId: string; now: Date },
) {
  if (!occurrences.length) return [];
  const [catalog, promos] = await Promise.all([listHolidayCatalog(cityId, city), listActivePromotions()]);
  const copy = holidayDictionaries[locale];
  const fill = holidayFiller(locale, city);

  return occurrences.map(({ holiday, date, daysLeft }) => {
    const text = copy.items[holiday.slug];
    const priced = attachPromosToProducts(catalog[holiday.slug] ?? [], promos, cityId);
    const alts = uniqueAlts(priced.map((product) => ({
      code: product.sku || product.slug,
      alt: citySafeText(product.imageAlt?.[locale], city, fill(copy.ui.productAlt, { product: pickLocaleText(product.names, locale), name: text.name })),
    })));
    const products = priced.map((product, i) => {
      const alt = alts[i]!;
      const description = citySafeText(product.blurb?.[locale], city, alt);
      return { ...product, imageAlt: { [locale]: alt }, blurb: { [locale]: description } } as Product;
    });
    const summary = summarizeHolidayPrices(products.map(holidayProductPrice));
    const cover = products[0];
    const shortDate = date ? formatHolidayDate(date, locale, false) : "";
    const offer = activeHolidayOffer(holiday, city, locale, now) ||
      (summary?.maxPercentOff ? fill(copy.ui.upTo, { percent: String(summary.maxPercentOff) }) : "");
    return {
      holiday,
      date,
      path: holidayPath(holiday.slug, city),
      href: `/${locale}${holidayPath(holiday.slug, city)}`,
      name: text.name,
      title: fill(text.title),
      seoTitle: fill(text.seoTitle),
      seoDescription: fill(text.seoDescription),
      banner: fill(text.banner),
      cta: text.cta,
      intro: fill(text.intro),
      collection: text.collection,
      guideTitle: text.guideTitle,
      guide: text.guide,
      faq: text.faq,
      shortDate,
      longDate: date ? formatHolidayDate(date, locale) : "",
      countdown: daysLeft === null ? "" : daysLeft === 0 ? copy.ui.today : daysLeft === 1 ? copy.ui.tomorrow
        : fill(copy.ui.inDays, { days: String(daysLeft) }),
      products,
      summary,
      priceLabel: summary ? fill(copy.ui.from, { price: formatVnd(summary.price, locale) }) : "",
      compareAtLabel: summary?.compareAt ? formatVnd(summary.compareAt, locale) : "",
      offer,
      cover: cover ? {
        src: cover.image,
        alt: cover.slug === holiday.products[0] ? text.coverAlt : pickLocaleText(cover.imageAlt, locale),
      } : null,
    };
  });
}

export type HolidayView = Awaited<ReturnType<typeof loadHolidayViews>>[number];

export function holidayHeroSlides(views: HolidayView[]): HomeHeroSlideData[] {
  return views.flatMap((view) => view.cover ? [{
    id: `holiday:${view.holiday.slug}`,
    desktopImage: view.cover.src,
    href: view.href,
    imageHref: view.href,
    copy: { kicker: view.shortDate, title: view.title, body: view.banner, cta: view.cta, imageAlt: view.cover.alt },
    theme: view.holiday.theme,
    price: view.priceLabel,
    compareAt: view.compareAtLabel || undefined,
    badge: view.offer || undefined,
  }] : []);
}

export function holidayMetadata(locale: Locale, input: {
  title: string; description: string; path: string; image?: { src: string; alt: string } | null;
}): Metadata {
  const meta = buildPageMetadata({ locale, title: input.title, description: input.description, pathWithoutLocale: input.path });
  if (!input.image) return meta;
  const images = [{ url: seoPublicUrl(input.image.src), alt: input.image.alt }];
  return {
    ...meta,
    openGraph: { ...meta.openGraph, images },
    twitter: { ...meta.twitter, images },
  };
}

export function holidayJsonLd(locale: Locale, city: CityQuerySlug, input: {
  title: string;
  description: string;
  path: string;
  crumbs: { name: string; path: string }[];
  image?: { src: string; alt: string } | null;
  products?: Product[];
  links?: { name: string; path: string }[];
  faq?: [string, string][];
}) {
  const url = (path: string) => seoPublicUrl(`/${locale}${path}`);
  const studio = STUDIO_CONTACTS.find((item) => item.slug === city)!;
  const { "@context": _context, ...page } = shopCatalogJsonLd(locale, {
    name: input.title,
    description: input.description,
    url: url(input.path),
    products: (input.products ?? []).map((product) => ({
      name: pickLocaleText(product.names, locale),
      description: pickLocaleText(product.blurb, locale),
      image: product.image,
      price: holidayProductPrice(product).price,
      sku: product.sku,
      slug: product.slug,
      ratingAverage: averageFromSums(product.ratingSum ?? 0, product.ratingCount ?? 0),
      ratingCount: product.ratingCount ?? 0,
    })),
  });
  void _context;
  const graph: object[] = [
    {
      ...page,
      "@id": `${url(input.path)}#page`,
      ...(input.image ? { primaryImageOfPage: { "@type": "ImageObject", url: seoPublicUrl(input.image.src), caption: input.image.alt } } : {}),
      ...(input.links ? {
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: input.links.length,
          itemListElement: input.links.map((link, i) => ({ "@type": "ListItem", position: i + 1, name: link.name, url: url(link.path) })),
        },
      } : {}),
      breadcrumb: { "@id": `${url(input.path)}#breadcrumb` },
      about: { "@type": "Florist", "@id": BRAND_ENTITY_IDS[city], name: `Sisters Flowers ${studio.nameEn}`, areaServed: { "@type": "City", name: studio.nameEn } },
    },
    {
      "@type": "BreadcrumbList",
      "@id": `${url(input.path)}#breadcrumb`,
      itemListElement: input.crumbs.map((crumb, i) => ({ "@type": "ListItem", position: i + 1, name: crumb.name, item: url(crumb.path) })),
    },
  ];
  if (input.faq?.length) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${url(input.path)}#faq`,
      inLanguage: localeHtmlLang[locale],
      mainEntity: input.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    });
  }
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");
}
