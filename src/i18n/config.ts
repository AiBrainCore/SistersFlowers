/** Public storefront locales — keep in sync with messages/* and language switcher. */
export const locales = ["vi", "en", "ru", "ko", "zh"] as const;
export type Locale = (typeof locales)[number];

/** First visit / bare `/` opens Vietnamese; other languages via the switcher. */
export const defaultLocale: Locale = "vi";

/** BCP 47 tags for `<html lang>` and hreflang-ish metadata. */
export const localeHtmlLang: Record<Locale, string> = {
  vi: "vi",
  en: "en",
  ru: "ru",
  ko: "ko",
  zh: "zh-CN",
};

/**
 * Always-native language names for the switcher (endonyms).
 * Never translate these into the active UI locale — a visitor who lands on
 * Chinese must still recognize “English” / “Русский” / “한국어”.
 */
export const localeNativeLabels: Record<Locale, string> = {
  en: "English",
  vi: "Tiếng Việt",
  ru: "Русский",
  ko: "한국어",
  zh: "中文",
};

/** Remembers last chosen language when landing on `/`. */
export const LOCALE_COOKIE = "sf_locale";

export function isLocale(value: string): value is Locale {
  return locales.includes(value as Locale);
}
