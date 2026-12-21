/** Google Business Profile store codes — safe for middleware and client (no Prisma). */

import {
  isCityQuerySlug,
  type CityQuerySlug,
} from "@/lib/city-slugs";

export const STORE_CODE_QUERY = "store_code";

/**
 * Codes registered for the two studios. They must match Merchant Center /
 * Google Business Profile. Da Nang is recognized on the website even while
 * its local inventory feed stays off.
 */
export const MERCHANT_STORE_CODES = {
  "SF-DALAT": "dalat",
  "SF-DANANG": "danang",
} as const;

export type MerchantStoreCode = keyof typeof MERCHANT_STORE_CODES;

export function normalizeStoreCode(
  value: string | null | undefined,
): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return trimmed.toUpperCase();
}

export function citySlugForStoreCode(
  value: string | null | undefined,
): CityQuerySlug | null {
  const code = normalizeStoreCode(value);
  if (!code) return null;
  const slug = MERCHANT_STORE_CODES[code as MerchantStoreCode];
  return slug && isCityQuerySlug(slug) ? slug : null;
}

export function storeCodeForCitySlug(
  slug: string | null | undefined,
): MerchantStoreCode | null {
  if (slug === "dalat") return "SF-DALAT";
  if (slug === "danang") return "SF-DANANG";
  return null;
}

export function firstSearchValue(
  value: string | string[] | undefined,
): string | null {
  if (Array.isArray(value)) return value[0]?.trim() || null;
  const trimmed = value?.trim();
  return trimmed || null;
}

export type StoreRequest =
  | { kind: "none" }
  | { kind: "valid"; storeCode: MerchantStoreCode; citySlug: CityQuerySlug }
  | { kind: "invalid"; raw: string };

/** `store_code` wins over `store`. Empty values mean the request has no store. */
export function readStoreRequest(input: {
  store_code?: string | string[] | null;
  store?: string | string[] | null;
}): StoreRequest {
  const raw =
    firstSearchValue(input.store_code ?? undefined) ||
    firstSearchValue(input.store ?? undefined);
  if (!raw) return { kind: "none" };
  const citySlug = citySlugForStoreCode(raw);
  const storeCode = storeCodeForCitySlug(citySlug);
  if (!citySlug || !storeCode) return { kind: "invalid", raw };
  return { kind: "valid", storeCode, citySlug };
}

export function merchantLinkTemplate(locale: string, slug: string) {
  return `https://sistersflowers.vn/${locale}/shop/${slug}?${STORE_CODE_QUERY}={store_code}`;
}
