import type { Locale } from "@/i18n/config";
import { locales } from "@/i18n/config";

/**
 * Safe in-app path for post-login redirect (e.g. back to checkout).
 * Rejects protocol-relative / external URLs.
 */
export function safeAuthNextPath(
  raw: string | null | undefined,
  locale: Locale,
): string | null {
  if (!raw) return null;
  let path = raw.trim();
  try {
    if (path.startsWith("http://") || path.startsWith("https://")) {
      const u = new URL(path);
      path = `${u.pathname}${u.search}`;
    }
  } catch {
    return null;
  }
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (path.includes("://")) return null;
  const okLocale = locales.some(
    (l) => path === `/${l}` || path.startsWith(`/${l}/`),
  );
  if (!okLocale) {
    // Allow bare /checkout → prefix active locale
    if (path === "/checkout" || path.startsWith("/checkout?")) {
      return `/${locale}${path}`;
    }
    return null;
  }
  return path;
}
