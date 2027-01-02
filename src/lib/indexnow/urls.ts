import { locales } from "@/i18n/config";
import { seoPublicUrl } from "@/lib/seo";
import { holidayCity, isHolidayPath } from "@/lib/holidays";
import { INDEXNOW_HOST } from "@/lib/indexnow/config";
import { resolveShopHub, shopHubPaths } from "@/lib/shop-hubs";

const STATIC_PUBLIC_PATHS = new Set([
  "",
  "/shop",
  "/custom",
  "/weddings",
  "/hotels",
  "/delivery",
  "/about",
  "/journal",
  "/workshops",
  "/contact",
  "/terms",
  "/privacy",
  "/payment-policy",
  "/return-policy",
]);

const BLOCKED_PREFIXES = [
  "/admin",
  "/api",
  "/auth",
  "/voucher",
  "/feeds",
];

const BLOCKED_SEGMENTS = [
  "/checkout",
  "/account",
  "/order/",
  "/unsubscribe",
  "/classic",
  "/hero-3d",
  "/hero-preview",
];

export function localeUrls(pathWithoutLocale: string): string[] {
  const path =
    pathWithoutLocale === "/"
      ? ""
      : pathWithoutLocale.startsWith("/")
        ? pathWithoutLocale
        : `/${pathWithoutLocale}`;
  return locales.map((locale) => seoPublicUrl(`/${locale}${path}`));
}

export function productUrls(slug: string): string[] {
  const clean = slug.trim().replace(/^\/+|\/+$/g, "");
  if (!clean) return [];
  return localeUrls(`/shop/${clean}`);
}

export function journalUrls(slug: string): string[] {
  const clean = slug.trim().replace(/^\/+|\/+$/g, "");
  if (!clean) return [];
  return localeUrls(`/journal/${clean}`);
}

export function workshopUrls(slug: string): string[] {
  const clean = slug.trim().replace(/^\/+|\/+$/g, "");
  if (!clean) return [];
  return localeUrls(`/workshops/${clean}`);
}

export function shopHubListingUrls(): string[] {
  return [
    ...localeUrls("/shop"),
    ...shopHubPaths().flatMap((path) => localeUrls(path)),
  ];
}

export function shopListingUrls(): string[] {
  return [...localeUrls(""), ...shopHubListingUrls()];
}

/**
 * Canonicalize and keep only public Sisters Flowers URLs.
 * Removed public URLs are allowed when `allowRemoved` is set by the caller
 * through the same public-path rules.
 */
export function normalizeIndexNowUrls(input: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    const normalized = normalizeOne(raw);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
  }
  return out;
}

function normalizeOne(raw: string): string | null {
  const value = String(raw || "").trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value, `https://${INDEXNOW_HOST}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  if (host !== INDEXNOW_HOST && host !== `www.${INDEXNOW_HOST}`) return null;
  if (url.username || url.password) return null;

  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (path === "/") return null;

  const lower = path.toLowerCase();
  if (BLOCKED_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}/`))) {
    return null;
  }
  if (BLOCKED_SEGMENTS.some((segment) => lower.includes(segment))) return null;

  const locale = locales.find(
    (item) => lower === `/${item}` || lower.startsWith(`/${item}/`),
  );
  if (!locale) return null;

  const rest = path.slice(locale.length + 1);
  if (isHolidayPath(rest)) {
    const city = holidayCity(url.searchParams.get("city")?.trim().toLowerCase());
    return `https://${INDEXNOW_HOST}/${locale}${rest}?city=${city}`;
  }
  const allowed =
    STATIC_PUBLIC_PATHS.has(rest) ||
    /^\/shop\/[^/]+$/.test(rest) ||
    /^\/journal\/[^/]+$/.test(rest) ||
    /^\/workshops\/[^/]+$/.test(rest);
  if (!allowed) return null;

  // Keep only indexable shop hubs. Other filters stay unsubmitted.
  const query = url.searchParams.toString();
  if (query && rest === "/shop") {
    const raw: Record<string, string> = {};
    url.searchParams.forEach((value, key) => {
      raw[key] = value;
    });
    const hub = resolveShopHub(raw);
    if (hub) return `https://${INDEXNOW_HOST}/${locale}${hub.path}`;
    return `https://${INDEXNOW_HOST}${path}`;
  }
  if (query) {
    return `https://${INDEXNOW_HOST}${path}`;
  }
  return `https://${INDEXNOW_HOST}${path}`;
}

export function chunkUrls(urls: string[], size = 100): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < urls.length; i += size) {
    chunks.push(urls.slice(i, i + size));
  }
  return chunks;
}
