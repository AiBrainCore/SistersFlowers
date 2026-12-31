import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { Be_Vietnam_Pro, Source_Serif_4 } from "next/font/google";
import {
  GoogleTagManagerBody,
  GoogleTagManagerHead,
} from "@/components/google-tag-manager";
import { excludeAnalyticsOnRequest, INTERNAL_ANALYTICS_COOKIE } from "@/lib/gtm";
import { BRAND } from "@/lib/brand";
import { resolveHtmlLangFromHeaders } from "@/lib/html-lang";
import { PUBLIC_SITE_ORIGIN, seoPublicUrl } from "@/lib/seo";
import "./globals.css";

/** SSR `<html lang>` from middleware — crawlers never run LocaleHtmlLang. */
function resolveHtmlLang(h: Awaited<ReturnType<typeof headers>>): string {
  return resolveHtmlLangFromHeaders({
    localeHeader: h.get("x-locale"),
    pathnameHeader: h.get("x-pathname"),
  });
}

const sans = Be_Vietnam_Pro({
  variable: "--font-sans",
  subsets: ["latin", "vietnamese"],
  // Shop/storefront use regular + medium + semibold only.
  weight: ["400", "500", "600"],
});

const serif = Source_Serif_4({
  variable: "--font-serif",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "600"],
});

const defaultOgImage = {
  url: seoPublicUrl(BRAND.ogDefault),
  width: 1024,
  height: 1024,
  alt: BRAND.name,
};

export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  title: {
    default: "Flower Shop Da Nang & Da Lat | Flower Delivery | Sisters Flowers",
    template: "%s · Sisters Flowers",
  },
  description:
    "Sisters Flowers flower shop in Da Nang and Da Lat. Bouquets, baskets, orchids and occasion flowers, with delivery or shop pickup.",
  verification: {
    google: "x2A3Uc3EjoMkvBm5FWlpKvh1egvj4pJ0xrIiCIpF2-c",
  },
  robots: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/brand/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    siteName: BRAND.name,
    images: [defaultOgImage],
  },
  twitter: {
    card: "summary_large_image",
    images: [defaultOgImage],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [h, jar] = await Promise.all([headers(), cookies()]);
  const htmlLang = resolveHtmlLang(h);
  const trackingExcluded = excludeAnalyticsOnRequest({
    pathname: h.get("x-pathname"),
    hasStaffSession: Boolean(jar.get("sf_admin")?.value),
    internalDevice: jar.get(INTERNAL_ANALYTICS_COOKIE)?.value,
  });
  return (
    <html
      lang={htmlLang}
      suppressHydrationWarning
      className={`${sans.variable} ${serif.variable} h-full antialiased`}
    >
      <head>
        {/* Merchant Center asks for this directive so Google can use the
            highest-resolution image on the page. Search preview size stays
            controlled by max-image-preview in metadata. */}
        <meta name="robots" content="max-image-size:large" />
        {/* Warm image origin before hero /_next/image fetches the CDN file. */}
        <link
          rel="preconnect"
          href="https://vztzjqodazcolxfcljsf.supabase.co"
          crossOrigin="anonymous"
        />
        <link
          rel="dns-prefetch"
          href="https://vztzjqodazcolxfcljsf.supabase.co"
        />
        {!trackingExcluded && <GoogleTagManagerHead />}
      </head>
      <body className="min-h-full bg-paper font-sans text-ink">
        {!trackingExcluded && <GoogleTagManagerBody />}
        {children}
      </body>
    </html>
  );
}
