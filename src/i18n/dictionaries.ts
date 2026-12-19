import type { Locale } from "./config";
import { fillSellerPlaceholders } from "@/lib/legal-seller";
import { en } from "./messages/en";
import { vi } from "./messages/vi";
import { ru } from "./messages/ru";
import { ko } from "./messages/ko";
import { zh } from "./messages/zh";

export type Dictionary = typeof en;

export const dictionaries: Record<Locale, Dictionary> = {
  en,
  vi,
  ru,
  ko,
  zh,
};

const cityCache = new Map<string, Dictionary>();

function applyPlaceholders(
  value: unknown,
  locale: Locale,
  cityName?: string,
): unknown {
  if (typeof value === "string") {
    const withCity = cityName ? value.replaceAll("{city}", cityName) : value;
    return fillSellerPlaceholders(withCity, locale);
  }
  if (Array.isArray(value)) {
    return value.map((item) => applyPlaceholders(item, locale, cityName));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value)) {
      out[key] = applyPlaceholders(nested, locale, cityName);
    }
    return out;
  }
  return value;
}

/** Pass `cityName` so every `{city}` token matches the active studio. */
export function getDictionary(locale: Locale, cityName?: string): Dictionary {
  const base = dictionaries[locale] ?? dictionaries.en;
  const key = `${locale}:${cityName || ""}:seller`;
  const hit = cityCache.get(key);
  if (hit) return hit;
  const next = applyPlaceholders(base, locale, cityName) as Dictionary;
  cityCache.set(key, next);
  return next;
}
