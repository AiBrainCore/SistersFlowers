import type { Locale } from "@/i18n/config";
import { pickLocaleText, type LocaleText } from "@/lib/locale-text";

/** Studio city labels for all storefront locales (DB still EN/VI only). */
export const CITY_LOCALE_NAMES: Record<string, LocaleText> = {
  danang: {
    en: "Da Nang",
    vi: "Đà Nẵng",
    ru: "Дананг",
    ko: "다낭",
    zh: "岘港",
  },
  dalat: {
    en: "Da Lat",
    vi: "Đà Lạt",
    ru: "Далат",
    ko: "달랏",
    zh: "大叻",
  },
};

/** Client-safe city label — keep free of next/headers / Prisma. */
export function cityDisplayName(
  city: { slug?: string; nameEn: string; nameVi: string },
  locale: Locale,
) {
  const mapped = city.slug ? CITY_LOCALE_NAMES[city.slug] : undefined;
  if (mapped) return pickLocaleText(mapped, locale);
  return pickLocaleText(
    { en: city.nameEn, vi: city.nameVi },
    locale,
  );
}
