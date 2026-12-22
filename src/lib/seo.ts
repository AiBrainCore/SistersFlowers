import type { Metadata } from "next";
import { localeHtmlLang, locales, type Locale } from "@/i18n/config";
import { BRAND } from "@/lib/brand";
import { LEGAL_SELLER } from "@/lib/legal-seller";

/** Canonical production origin — never use localhost in live auth/email links. */
export const PUBLIC_SITE_ORIGIN = "https://sistersflowers.vn";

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
      // Keep city delivery intent in the SERP snippet whenever missing.
      const room = 160 - hint.length - 2;
      const head = text
        .replace(/[.。．!?？…]+$/u, "")
        .slice(0, Math.max(40, room))
        .trim();
      text = `${head}. ${hint}`;
    }
  }

  return text.replace(/\s+/g, " ").trim().slice(0, 160);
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
    image: [siteUrl(input.image)],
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
  const home = siteUrl(`/${locale}`);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${home}#organization`,
        name: BRAND.name,
        legalName: LEGAL_SELLER.legalNameVi,
        taxID: LEGAL_SELLER.taxCode,
        email: LEGAL_SELLER.email,
        url: home,
        logo: siteUrl(BRAND.icon512),
        foundingDate: "2020",
        address: {
          "@type": "PostalAddress",
          streetAddress: "53 Lương Nhữ Hộc, Phường Hòa Cường",
          addressLocality: "Đà Nẵng",
          addressCountry: "VN",
        },
        sameAs: [
          "https://wa.me/84327453536",
          siteUrl("/vi"),
          siteUrl("/en"),
          siteUrl("/ru"),
          siteUrl("/ko"),
          siteUrl("/zh"),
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
            availableLanguage: [
              "Vietnamese",
              "English",
              "Russian",
              "Korean",
              "Chinese",
            ],
          },
        ],
      },
      {
        "@type": "Florist",
        "@id": `${home}#danang`,
        name: "Sisters Flowers Da Nang",
        parentOrganization: { "@id": `${home}#organization` },
        url: home,
        image: siteUrl("/bouquets/shown/w-01.jpg"),
        telephone: ["+84-904-985-761", "+84-327-453-536"],
        address: {
          "@type": "PostalAddress",
          streetAddress: "53 Lương Nhữ Hộc, Hòa Cường, Đà Nẵng",
          addressLocality: "Da Nang",
          addressCountry: "VN",
        },
        areaServed: {
          "@type": "City",
          name: "Da Nang",
        },
        priceRange: "₫₫",
        sameAs: ["https://wa.me/84327453536"],
      },
      {
        "@type": "Florist",
        "@id": `${home}#dalat`,
        name: "Sisters Flowers Da Lat",
        parentOrganization: { "@id": `${home}#organization` },
        url: home,
        image: siteUrl("/bouquets/shown/w-06.jpg"),
        telephone: ["+84-964-889-329", "+84-904-985-761"],
        address: {
          "@type": "PostalAddress",
          streetAddress: "27T Đường Thi Sách, Cam Ly",
          addressLocality: "Da Lat",
          addressRegion: "Lam Dong",
          postalCode: "67000",
          addressCountry: "VN",
        },
        areaServed: {
          "@type": "City",
          name: "Da Lat",
        },
        priceRange: "₫₫",
        sameAs: ["https://wa.me/84327453536"],
      },
      {
        "@type": "WebSite",
        "@id": `${home}#website`,
        url: home,
        name: "Sisters Flowers",
        publisher: { "@id": `${home}#organization` },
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
          target: `${siteUrl(`/${locale}/shop`)}?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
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
    image: [siteUrl(product.image)],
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
