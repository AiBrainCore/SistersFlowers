import type { Metadata } from "next";
import { localeHtmlLang, locales, type Locale } from "@/i18n/config";
import { BRAND } from "@/lib/brand";
import { LEGAL_SELLER } from "@/lib/legal-seller";
import {
  STUDIO_CONTACTS,
  STUDIO_GBP_NAME,
  studioMapsUrl,
  type StudioContact,
} from "@/lib/studio-contacts";

function studioTelephone(studio: StudioContact) {
  return studio.phones.map((phone) => `+${phone.digits}`);
}

function floristJsonLd(studio: StudioContact) {
  const id =
    studio.slug === "dalat" ? BRAND_ENTITY_IDS.dalat : BRAND_ENTITY_IDS.danang;
  const locality = studio.slug === "dalat" ? "Da Lat" : "Da Nang";
  const street =
    studio.slug === "dalat"
      ? "27T Đường Thi Sách, Cam Ly"
      : "53 Lương Nhữ Hộc, Phường Hòa Cường";
  return {
    "@type": "Florist" as const,
    "@id": id,
    name: `Sisters Flowers ${locality}`,
    alternateName: STUDIO_GBP_NAME,
    parentOrganization: { "@id": BRAND_ENTITY_IDS.organization },
    url: seoPublicUrl("/"),
    image: seoPublicUrl(studio.image),
    telephone: studioTelephone(studio),
    address: {
      "@type": "PostalAddress" as const,
      streetAddress: street,
      addressLocality: locality,
      ...(studio.slug === "dalat"
        ? { addressRegion: "Lam Dong", postalCode: "67000" }
        : {}),
      addressCountry: "VN",
    },
    geo: {
      "@type": "GeoCoordinates" as const,
      latitude: studio.lat,
      longitude: studio.lng,
    },
    hasMap: studioMapsUrl(studio),
    areaServed: {
      "@type": "City" as const,
      name: locality,
    },
    priceRange: "₫₫",
    sameAs: [
      studio.socials.facebook,
      studio.socials.tiktok,
      `https://wa.me/${studio.primaryDigits}`,
    ],
  };
}

/** Canonical production origin — never use localhost in live auth/email links. */
export const PUBLIC_SITE_ORIGIN = "https://sistersflowers.vn";

/**
 * Stable brand entity ids — not locale-prefixed — so Contact, Home, and
 * other pages refer to the same Organization and Florist nodes.
 */
export const BRAND_ENTITY_IDS = {
  organization: `${PUBLIC_SITE_ORIGIN}/#organization`,
  website: `${PUBLIC_SITE_ORIGIN}/#website`,
  danang: `${PUBLIC_SITE_ORIGIN}/#danang`,
  dalat: `${PUBLIC_SITE_ORIGIN}/#dalat`,
} as const;

function resolveSiteOrigin(): string {
  const candidates = [
    process.env.MAIL_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
  ];
  for (const raw of candidates) {
    const value = raw?.trim().replace(/\/$/, "");
    if (!value) continue;
    if (/localhost|127\.0\.0\.1/i.test(value)) continue;
    return value;
  }
  // Local dev only: allow localhost when explicitly permitted or not in production.
  if (
    process.env.ALLOW_LOCALHOST_SITE_URL === "1" ||
    process.env.NODE_ENV !== "production"
  ) {
    const local =
      process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ||
      "http://localhost:3000";
    return local;
  }
  return PUBLIC_SITE_ORIGIN;
}

/** Absolute public URL for redirects, emails, and SEO. */
export function siteUrl(path = "") {
  // Already-absolute CDN/catalog URLs must not be prefixed with the site origin
  // (was producing https://sistersflowers.vn/https://….supabase.co/…).
  if (/^https?:\/\//i.test(path)) return path;
  const base = resolveSiteOrigin();
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${base}${clean === "/" ? "" : clean}`;
}

/**
 * SEO / Open Graph absolute URLs — always the public production origin.
 * Never bake localhost into crawler-facing meta (root layout fallbacks, OG, Twitter).
 */
export function seoPublicUrl(path = "") {
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith("/") ? path : `/${path}`;
  return `${PUBLIC_SITE_ORIGIN}${clean === "/" ? "" : clean}`;
}

export function localeAlternates(pathWithoutLocale: string) {
  const path =
    !pathWithoutLocale || pathWithoutLocale === "/"
      ? ""
      : pathWithoutLocale.startsWith("/")
        ? pathWithoutLocale
        : `/${pathWithoutLocale}`;

  const languages: Record<string, string> = {};
  for (const locale of locales) {
    // Google prefers zh-CN for Simplified Chinese hreflang.
    const hrefLang = locale === "zh" ? "zh-CN" : locale;
    languages[hrefLang] = seoPublicUrl(`/${locale}${path}`);
  }
  languages["x-default"] = seoPublicUrl(`/vi${path}`);

  return {
    canonical: undefined as string | undefined,
    languages,
  };
}

/** Whole sentences first, otherwise a complete word plus an ellipsis. */
function shortenSnippet(text: string, limit: number): string {
  if (text.length <= limit) return text;
  if (limit < 2) return "";
  const sentenceSegments = new Intl.Segmenter(undefined, { granularity: "sentence" });
  let complete = "";
  for (const { segment } of sentenceSegments.segment(text)) {
    if ((complete + segment).trim().length > limit) break;
    complete += segment;
  }
  if (complete.trim().length >= limit * 0.6) return complete.trim();

  // Intl.Segmenter also respects word boundaries for Chinese and Korean.
  const words = new Intl.Segmenter(undefined, { granularity: "word" });
  let boundary = 0;
  for (const { index, segment, isWordLike } of words.segment(text)) {
    if (index + segment.length >= limit) break;
    if (isWordLike) boundary = index + segment.length;
  }
  return boundary > 0 ? text.slice(0, boundary).trimEnd() + "…" : complete.trim();
}

/** Locale-consistent product meta description for SERP snippets (not footer chrome). */
export function buildProductMetaDescription({
  name,
  seoDescription,
  blurb,
  story,
  deliveryHint,
}: {
  name: string;
  seoDescription?: string;
  blurb?: string;
  story?: string;
  /** Short same-locale delivery line, e.g. "Flower delivery in Da Nang & Da Lat." */
  deliveryHint?: string;
}): string {
  const productName = name.trim();
  let text = (
    seoDescription?.trim() ||
    blurb?.trim() ||
    story?.trim() ||
    productName
  ).replace(/\s+/g, " ");

  // Prefer a description that still names the product for mixed-language SERPs.
  if (
    productName &&
    text &&
    !text.toLocaleLowerCase().includes(productName.toLocaleLowerCase())
  ) {
    text = `${productName}. ${text}`;
  }

  const hint = deliveryHint?.trim();
  if (hint) {
    const needle = hint.slice(0, Math.min(18, hint.length)).toLocaleLowerCase();
    if (!text.toLocaleLowerCase().includes(needle)) {
      // Keep the delivery hint only if it leaves useful room for the product.
      const room = 160 - hint.length - 2;
      if (room >= 50) {
        const head = shortenSnippet(text, room);
        if (head) {
          return `${head}${/[.。．!?？…]$/u.test(head) ? " " : ". "}${hint}`;
        }
      }
    }
  }

  return shortenSnippet(text.replace(/\s+/g, " ").trim(), 160);
}

/** Keep one brand mention and stop the root title template from appending it again. */
export function storefrontTitle(title: string) {
  const clean = title.replace(/\s+/g, " ").trim();
  if (/sisters flowers/i.test(clean)) return clean;
  return `${clean} | ${BRAND.name}`;
}

export function buildPageMetadata({
  locale,
  title,
  description,
  pathWithoutLocale = "",
}: {
  locale: Locale;
  title: string;
  description: string;
  pathWithoutLocale?: string;
}): Metadata {
  const path =
    pathWithoutLocale === "/"
      ? ""
      : pathWithoutLocale.startsWith("/")
        ? pathWithoutLocale
        : pathWithoutLocale
          ? `/${pathWithoutLocale}`
          : "";
  const url = seoPublicUrl(`/${locale}${path}`);
  const alternates = localeAlternates(path);
  const ogImage = {
    url: seoPublicUrl(BRAND.ogDefault),
    width: 1024,
    height: 1024,
    alt: BRAND.name,
  };
  const ogLocale =
    (
      {
        vi: "vi_VN",
        en: "en_US",
        ru: "ru_RU",
        ko: "ko_KR",
        zh: "zh_CN",
      } as const
    )[locale] ?? "en_US";

  const pageTitle = storefrontTitle(title);
  return {
    metadataBase: new URL(PUBLIC_SITE_ORIGIN),
    title: { absolute: pageTitle },
    description,
    alternates: {
      canonical: url,
      languages: alternates.languages,
    },
    openGraph: {
      title: pageTitle,
      description,
      url,
      siteName: BRAND.name,
      locale: ogLocale,
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: pageTitle,
      description,
      images: [ogImage],
    },
  };
}

/**
 * GSC / Merchant listing: Offer.shippingDetails (non-critical but recommended).
 * Local VN city delivery — fee band from DeliveryConfig (near studio → mid zone).
 * Farther / quote-only zones stay checkout-only, not overstated here.
 * Same-day / next-day handling + transit.
 */
export function vnLocalDeliveryShippingDetails() {
  return {
    "@type": "OfferShippingDetails" as const,
    shippingRate: {
      "@type": "MonetaryAmount" as const,
      // Within 5 km the fee is 30,000 VND. Farther addresses add a per-km fee, so no maximum is published.
      value: 30000,
      currency: "VND",
    },
    shippingDestination: {
      "@type": "DefinedRegion" as const,
      addressCountry: "VN",
    },
    deliveryTime: {
      "@type": "ShippingDeliveryTime" as const,
      handlingTime: {
        "@type": "QuantitativeValue" as const,
        minValue: 0,
        maxValue: 1,
        unitCode: "DAY",
      },
      transitTime: {
        "@type": "QuantitativeValue" as const,
        minValue: 0,
        maxValue: 1,
        unitCode: "DAY",
      },
    },
  };
}

/**
 * Fresh-cut flowers: no standard returns (matches /return-policy copy).
 * GSC recommends hasMerchantReturnPolicy on Offer — NotPermitted is correct
 * for perishable bouquets (wilting / buyer’s remorse are not returnable).
 */
export function freshFlowerReturnPolicyJsonLd(locale: Locale = "vi") {
  return {
    "@type": "MerchantReturnPolicy" as const,
    "@id": `${siteUrl(`/${locale}/return-policy`)}#policy`,
    applicableCountry: "VN",
    returnPolicyCategory:
      "https://schema.org/MerchantReturnNotPermitted" as const,
    merchantReturnLink: siteUrl(`/${locale}/return-policy`),
  };
}

export function productOfferJsonLd(
  price: number,
  url: string,
  locale: Locale = "vi",
) {
  return {
    "@type": "Offer" as const,
    priceCurrency: "VND",
    price,
    availability: "https://schema.org/InStock",
    url,
    shippingDetails: vnLocalDeliveryShippingDetails(),
    hasMerchantReturnPolicy: freshFlowerReturnPolicyJsonLd(locale),
  };
}

/** Handmade florist goods have no GTIN — brand satisfies GSC global identifier. */
export function productBrandJsonLd() {
  return {
    "@type": "Brand" as const,
    name: BRAND.name,
  };
}

/**
 * GSC "Missing aggregateRating" is non-critical. Only emit when real guest
 * star votes exist — never invent ratings to clear the warning.
 */
export function productAggregateRatingJsonLd(
  ratingAverage?: number | null,
  ratingCount?: number | null,
) {
  const count = ratingCount ?? 0;
  if (
    count <= 0 ||
    ratingAverage == null ||
    ratingAverage < 1 ||
    ratingAverage > 5
  ) {
    return null;
  }
  return {
    "@type": "AggregateRating" as const,
    ratingValue: ratingAverage,
    reviewCount: count,
    bestRating: 5,
    worstRating: 1,
  };
}

export function productJsonLd(input: {
  locale: Locale;
  name: string;
  description: string;
  image: string;
  price: number;
  url: string;
  /** Studio SKU when present (not a GTIN). */
  sku?: string | null;
  /** Only include when real guest star ratings exist (never invent). */
  ratingAverage?: number | null;
  ratingCount?: number | null;
  /** Present on store-specific landing pages so the offer matches that studio. */
  store?: {
    name: string;
    address: string;
  } | null;
}) {
  const name = input.name.trim();
  const description = input.description.trim() || name;
  const sku = input.sku?.trim() || "";
  const aggregateRating = productAggregateRatingJsonLd(
    input.ratingAverage,
    input.ratingCount,
  );
  const offer = productOfferJsonLd(input.price, input.url, input.locale);
  const storeName = input.store?.name.trim() || "";
  const storeAddress = input.store?.address.trim() || "";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description,
    brand: productBrandJsonLd(),
    ...(sku ? { sku } : {}),
    inLanguage: localeHtmlLang[input.locale],
    image: [seoPublicUrl(input.image.trim())],
    offers:
      storeName && storeAddress
        ? {
            ...offer,
            availableAtOrFrom: {
              "@type": "Florist",
              name: storeName,
              address: {
                "@type": "PostalAddress",
                streetAddress: storeAddress,
                addressCountry: "VN",
              },
            },
          }
        : offer,
    ...(aggregateRating ? { aggregateRating } : {}),
  };
}

export function organizationJsonLd(locale: Locale) {
  const home = seoPublicUrl(`/${locale}`);
  const danang = STUDIO_CONTACTS.find((studio) => studio.slug === "danang")!;
  const dalat = STUDIO_CONTACTS.find((studio) => studio.slug === "dalat")!;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": BRAND_ENTITY_IDS.organization,
        name: BRAND.name,
        legalName: LEGAL_SELLER.legalNameVi,
        taxID: LEGAL_SELLER.taxCode,
        email: LEGAL_SELLER.email,
        url: seoPublicUrl("/"),
        logo: seoPublicUrl(BRAND.icon512),
        foundingDate: "2020",
        address: {
          "@type": "PostalAddress",
          streetAddress: "53 Lương Nhữ Hộc, Phường Hòa Cường",
          addressLocality: "Đà Nẵng",
          addressCountry: "VN",
        },
        sameAs: [
          danang.socials.facebook,
          dalat.socials.facebook,
          danang.socials.tiktok,
          dalat.socials.tiktok,
        ],
        hasMerchantReturnPolicy: freshFlowerReturnPolicyJsonLd(locale),
        areaServed: [
          { "@type": "City", name: "Da Lat" },
          { "@type": "City", name: "Da Nang" },
        ],
        contactPoint: [
          {
            "@type": "ContactPoint",
            telephone: "+84-327-453-536",
            contactType: "customer service",
            areaServed: ["Da Lat", "Da Nang", "VN"],
            url: seoPublicUrl(`/${locale}/contact`),
          },
        ],
      },
      floristJsonLd(danang),
      floristJsonLd(dalat),
      {
        "@type": "WebSite",
        "@id": BRAND_ENTITY_IDS.website,
        url: home,
        name: "Sisters Flowers",
        publisher: { "@id": BRAND_ENTITY_IDS.organization },
        inLanguage: [
          (
            {
              vi: "vi-VN",
              en: "en-US",
              ru: "ru-RU",
              ko: "ko-KR",
              zh: "zh-CN",
            } as const
          )[locale] ?? "en-US",
          "vi-VN",
          "en-US",
          "ru-RU",
          "ko-KR",
          "zh-CN",
        ],
        potentialAction: {
          "@type": "SearchAction",
          target: `${seoPublicUrl(`/${locale}/shop`)}?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  };
}

/** Contact page schema. Reuses the brand Organization and Florist @ids. */
export function contactPageJsonLd(
  locale: Locale,
  input: { name: string; description: string },
) {
  const url = seoPublicUrl(`/${locale}/contact`);
  const brand = organizationJsonLd(locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ContactPage",
        "@id": `${url}#contactpage`,
        url,
        name: input.name,
        description: input.description,
        inLanguage:
          (
            {
              vi: "vi-VN",
              en: "en-US",
              ru: "ru-RU",
              ko: "ko-KR",
              zh: "zh-CN",
            } as const
          )[locale] ?? "en-US",
        isPartOf: { "@id": BRAND_ENTITY_IDS.website },
        about: { "@id": BRAND_ENTITY_IDS.organization },
        mainEntity: [
          { "@id": BRAND_ENTITY_IDS.danang },
          { "@id": BRAND_ENTITY_IDS.dalat },
        ],
      },
      ...brand["@graph"],
    ],
  };
}

/** Workshop / class Event schema — helps GEO + Search show studio events. */
export function workshopEventJsonLd(input: {
  locale: Locale;
  name: string;
  description: string;
  url: string;
  image?: string | null;
  startDate: string;
  endDate?: string | null;
  status: string;
  venueName: string;
  venueAddress: string;
  citySlug: string;
  priceVnd?: number | null;
}) {
  const isPast =
    input.status === "past" ||
    input.status === "archived" ||
    input.status === "closed";
  const street =
    input.venueAddress ||
    (input.citySlug === "dalat"
      ? "27T Đường Thi Sách, Cam Ly"
      : "53 Lương Nhữ Hộc, Hòa Cường");
  const locality = input.citySlug === "dalat" ? "Da Lat" : "Da Nang";
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: input.name,
    description: input.description,
    url: input.url,
    ...(input.image
      ? {
          image: [
            input.image.startsWith("http")
              ? input.image
              : siteUrl(input.image),
          ],
        }
      : {}),
    startDate: input.startDate,
    ...(input.endDate ? { endDate: input.endDate } : {}),
    eventStatus: isPast
      ? "https://schema.org/EventScheduled"
      : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: input.venueName || `Sisters Flowers ${locality}`,
      address: {
        "@type": "PostalAddress",
        streetAddress: street,
        addressLocality: locality,
        addressCountry: "VN",
      },
    },
    organizer: {
      "@type": "Florist",
      name: `Sisters Flowers ${locality}`,
      url: siteUrl(`/${input.locale}`),
    },
    ...(input.priceVnd != null && input.priceVnd > 0 && !isPast
      ? {
          offers: {
            "@type": "Offer",
            price: input.priceVnd,
            priceCurrency: "VND",
            availability: "https://schema.org/InStock",
            url: input.url,
          },
        }
      : {}),
  };
}

type ListProductJsonLdInput = {
  sku?: string | null;
  name: string;
  description: string;
  image: string;
  price: number;
  slug: string;
  ratingAverage?: number | null;
  ratingCount?: number | null;
};

function listProductItemJsonLd(locale: Locale, product: ListProductJsonLdInput) {
  const name = product.name.trim();
  const description = product.description.trim() || name;
  const url = siteUrl(`/${locale}/shop/${product.slug}`);
  const aggregateRating = productAggregateRatingJsonLd(
    product.ratingAverage,
    product.ratingCount,
  );
  return {
    "@type": "Product" as const,
    name,
    description,
    brand: productBrandJsonLd(),
    ...(product.sku?.trim() ? { sku: product.sku.trim() } : {}),
    image: [seoPublicUrl(product.image.trim())],
    url,
    offers: productOfferJsonLd(product.price, url, locale),
    ...(aggregateRating ? { aggregateRating } : {}),
  };
}

export function homepageProductListJsonLd(
  locale: Locale,
  products: ListProductJsonLdInput[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Featured bouquets",
    itemListElement: products.map((product, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: listProductItemJsonLd(locale, product),
    })),
  };
}

/** Shop hub — CollectionPage + ItemList for the products on the current page. */
export function shopCatalogJsonLd(
  locale: Locale,
  input: {
    name: string;
    description: string;
    url: string;
    products: ListProductJsonLdInput[];
  },
) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    description: input.description,
    url: input.url,
    isPartOf: {
      "@type": "WebSite",
      name: BRAND.name,
      url: siteUrl(`/${locale}`),
    },
    inLanguage:
      (
        {
          vi: "vi-VN",
          en: "en-US",
          ru: "ru-RU",
          ko: "ko-KR",
          zh: "zh-CN",
        } as const
      )[locale] ?? "en-US",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: input.products.length,
      itemListElement: input.products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: siteUrl(`/${locale}/shop/${product.slug}`),
        item: listProductItemJsonLd(locale, product),
      })),
    },
  };
}
