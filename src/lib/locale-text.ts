import type { Locale } from "@/i18n/config";

/** Map of locale → copy. Missing locales fall back en → vi → first non-empty. */
export type LocaleText = Partial<Record<Locale, string>>;

export function pickLocaleText(
  map: LocaleText | null | undefined,
  locale: Locale,
): string {
  if (!map) return "";
  const order: Locale[] = [
    locale,
    "en",
    "vi",
    "ru",
    "ko",
    "zh",
  ];
  for (const key of order) {
    const text = map[key]?.trim();
    if (text) return text;
  }
  return "";
}

/** Build locale map from classic En/Vi columns plus optional Ru/Ko/Zh. */
export function localeTextFromColumns(input: {
  en?: string | null;
  vi?: string | null;
  ru?: string | null;
  ko?: string | null;
  zh?: string | null;
}): LocaleText {
  return {
    en: input.en || "",
    vi: input.vi || "",
    ru: input.ru || "",
    ko: input.ko || "",
    zh: input.zh || "",
  };
}

/** Bilingual attribute/category name with optional Ru/Ko/Zh columns. */
export function localizedName(
  row: {
    nameEn: string;
    nameVi: string;
    nameRu?: string | null;
    nameKo?: string | null;
    nameZh?: string | null;
  },
  locale: Locale,
): string {
  return pickLocaleText(
    localeTextFromColumns({
      en: row.nameEn,
      vi: row.nameVi,
      ru: row.nameRu,
      ko: row.nameKo,
      zh: row.nameZh,
    }),
    locale,
  );
}
