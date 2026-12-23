import { LOCALE_COOKIE, type Locale } from "@/i18n/config";

export function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale};path=/;max-age=31536000;samesite=lax`;
}

/** Same page under another locale. Keeps the query string, including store_code. */
export function localeHref(pathname: string, locale: Locale, search = "") {
  const rest = pathname.split("/").slice(2).join("/");
  const query = search && !search.startsWith("?") ? `?${search}` : search;
  return `/${locale}${rest ? `/${rest}` : ""}${query}`;
}

/**
 * Full navigation, matching the language switcher.
 * Soft client transitions can keep a stale locale layout.
 */
export function switchStorefrontLocale(locale: Locale, href: string) {
  rememberLocale(locale);
  window.location.assign(href);
}
