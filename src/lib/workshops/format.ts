import type { Locale } from "@/i18n/config";
import { pickLocalized } from "@/lib/workshops/types";

export function formatWorkshopDate(
  date: Date,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  }).format(date);
}

export function formatVnd(amount: number, locale: Locale) {
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function timeLabel(
  startTime: string | null | undefined,
  locale: Locale,
  dictionary: { timeTbd: string },
) {
  const t = startTime?.trim();
  if (!t) return dictionary.timeTbd;
  return t;
}

export function cityLabel(citySlug: string, locale: Locale) {
  if (citySlug === "dalat") return locale === "vi" ? "Đà Lạt" : "Da Lat";
  if (citySlug === "danang") return locale === "vi" ? "Đà Nẵng" : "Da Nang";
  return citySlug;
}

export function workshopPublicPath(slug: string) {
  return `/workshops/${slug}`;
}

export function workshopAbsoluteUrl(locale: Locale, slug: string) {
  const base = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://sistersflowers.vn"
  ).replace(/\/$/, "");
  return `${base}/${locale}${workshopPublicPath(slug)}`;
}

export function packageSummary(
  pkg: {
    name: unknown;
    adultsDefault: number;
    childrenDefault: number;
    treesIncluded: number;
    drinksIncluded: number;
    snacksIncluded: number;
    certificatesCount: number;
    description: unknown;
  },
  locale: Locale,
) {
  return {
    name: pickLocalized(pkg.name, locale),
    description: pickLocalized(pkg.description, locale),
    adults: pkg.adultsDefault,
    children: pkg.childrenDefault,
    trees: pkg.treesIncluded,
    drinks: pkg.drinksIncluded,
    snacks: pkg.snacksIncluded,
    certificates: pkg.certificatesCount,
  };
}
