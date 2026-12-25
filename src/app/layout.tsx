import type { Metadata } from "next";
import { headers } from "next/headers";
import { Be_Vietnam_Pro, Source_Serif_4 } from "next/font/google";
import {
  GoogleTagManagerBody,
  GoogleTagManagerHead,
} from "@/components/google-tag-manager";
import { BRAND } from "@/lib/brand";
import { resolveHtmlLangFromHeaders } from "@/lib/html-lang";
import { PUBLIC_SITE_ORIGIN, seoPublicUrl } from "@/lib/seo";
import "./globals.css";

/** SSR `<html lang>` from middleware — crawlers never run LocaleHtmlLang. */
async function resolveHtmlLang(): Promise<string> {
  const h = await headers();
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
  const htmlLang = await resolveHtmlLang();
  return (
    <html
      lang={htmlLang}
      suppressHydrationWarning
      className={`${sans.variable} ${serif.variable} h-full antialiased`}
    >
      <head>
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
        <GoogleTagManagerHead />
      </head>
      <body className="min-h-full bg-paper font-sans text-ink">
        <GoogleTagManagerBody />
        {children}
      </body>
    </html>
  );
}
