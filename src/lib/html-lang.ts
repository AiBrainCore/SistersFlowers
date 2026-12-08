import {
  defaultLocale,
  isLocale,
  localeHtmlLang,
} from "@/i18n/config";

/**
 * Resolve BCP 47 `<html lang>` from middleware request headers.
 * Prefer `x-locale`; fall back to the first path segment of `x-pathname`.
 */
export function resolveHtmlLangFromHeaders(input: {
  localeHeader?: string | null;
  pathnameHeader?: string | null;
}): string {
  const fromHeader = input.localeHeader?.trim();
  if (fromHeader && isLocale(fromHeader)) {
    return localeHtmlLang[fromHeader];
  }
  const pathname = input.pathnameHeader?.trim() || "";
  const first = pathname.split("/").filter(Boolean)[0];
  if (first && isLocale(first)) {
    return localeHtmlLang[first];
  }
  return localeHtmlLang[defaultLocale];
}
