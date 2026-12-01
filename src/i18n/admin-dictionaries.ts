import { en } from "./admin/en";
import { vi } from "./admin/vi";
import { ru } from "./admin/ru";
import { ko } from "./admin/ko";
import { zh } from "./admin/zh";

export type AdminLocale = "en" | "vi" | "ru" | "ko" | "zh";
export type AdminDictionary = typeof en;

export const adminLocales: AdminLocale[] = ["en", "vi", "ru", "ko", "zh"];

/** Native labels for the admin language switcher. */
export const adminLocaleLabels: Record<AdminLocale, string> = {
  en: "English",
  vi: "Tiếng Việt",
  ru: "Русский",
  ko: "한국어",
  zh: "简体中文",
};

export function getAdminDictionary(locale: AdminLocale): AdminDictionary {
  switch (locale) {
    case "vi":
      return vi;
    case "ru":
      return ru;
    case "ko":
      return ko;
    case "zh":
      return zh;
    default:
      return en;
  }
}
