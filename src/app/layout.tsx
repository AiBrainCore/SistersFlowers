import type { Metadata } from "next";
import { headers } from "next/headers";
import { Be_Vietnam_Pro, Source_Serif_4 } from "next/font/google";
import {
  GoogleTagManagerBody,
  GoogleTagManagerHead,
} from "@/components/google-tag-manager";
import { resolveHtmlLangFromHeaders } from "@/lib/html-lang";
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

export const metadata: Metadata = {
  title: {
    default: "Sisters Flowers | Flower Delivery Da Nang & Da Lat, Vietnam",
    template: "%s · Sisters Flowers",
  },
  description:
    "Handcrafted bouquets and gifts from Sisters Flowers. Flower delivery in Da Nang and Da Lat, Vietnam — English & Vietnamese.",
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
    images: [
      {
        url: "/brand/og-default.png",
        width: 1024,
        height: 1024,
        alt: "Sisters Flowers",
      },
    ],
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
