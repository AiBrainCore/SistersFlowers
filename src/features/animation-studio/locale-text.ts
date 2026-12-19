import type { AdminLocale } from "@/i18n/admin-dictionaries";

export type FiveTitles = {
  titleEn: string;
  titleVi: string;
  titleRu: string;
  titleKo: string;
  titleZh: string;
};

export function localizedTitle(locale: AdminLocale, row: FiveTitles): string {
  const map: Record<AdminLocale, string> = {
    en: row.titleEn,
    vi: row.titleVi,
    ru: row.titleRu,
    ko: row.titleKo,
    zh: row.titleZh,
  };
  return map[locale] || row.titleEn || row.titleVi;
}

export function localizedName(
  locale: AdminLocale,
  row: { nameEn: string; nameVi: string; nameRu: string; nameKo: string; nameZh: string },
): string {
  return localizedTitle(locale, {
    titleEn: row.nameEn,
    titleVi: row.nameVi,
    titleRu: row.nameRu,
    titleKo: row.nameKo,
    titleZh: row.nameZh,
  });
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
