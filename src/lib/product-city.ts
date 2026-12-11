import { prisma } from "@/lib/db";
import type { Product } from "@/data/products";
import { ensureNetworkLocations } from "@/lib/locations";
import { getNetworkListPrice } from "@/lib/network-pricing";
import {
  baseSizePrices,
  citySizePrices,
  type SizePriceMap,
} from "@/lib/product-sizes";

export const CITY_PRICE_SLUGS = ["danang", "dalat"] as const;
export type CityPriceSlug = (typeof CITY_PRICE_SLUGS)[number];

export type CityStockPublic = {
  cityId: string;
  citySlug: string;
  cityNameEn: string;
  cityNameVi: string;
  available: boolean;
  /** Legacy DB fields — ignored for sell price (one network price). */
  priceOverride: number | null;
  sizePrices: SizePriceMap;
};

/**
 * Apply network list price. City slug is retained for callers that also check
 * availability separately — it must not change the sell amount.
 */
export function resolveCityPrice(
  product: Pick<Product, "price" | "sizePrices" | "productType" | "cityStock">,
  _citySlug?: string | null,
): number {
  return getNetworkListPrice(product);
}

/** @deprecated Name kept for call-sites — price is network-only. */
export function withCityPrice(
  product: Product,
  _citySlug?: string | null,
): Product {
  return {
    ...product,
    price: getNetworkListPrice(product),
  };
}

/** @deprecated City overrides no longer affect sell price. */
export async function getCityPriceOverrideMap(
  _cityId: string,
): Promise<Map<string, number | null>> {
  return new Map();
}

/** Network list price only — city override maps ignored. */
export function applyOverrideMap(
  product: Product,
  _overrides?: Map<string, number | null> | null,
  _citySlug?: string | null,
): Product {
  return {
    ...product,
    price: getNetworkListPrice(product),
  };
}

export async function listCitiesForPricing() {
  await ensureNetworkLocations();
  const cities = await prisma.city.findMany({
    where: { slug: { in: [...CITY_PRICE_SLUGS] } },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      nameEn: true,
      nameVi: true,
    },
  });
  return cities;
}

export type CityStockWrite = {
  cityId: string;
  available: boolean;
  priceOverride: number | null;
  priceSm: number | null;
  priceMd: number | null;
  priceLg: number | null;
  priceGrand: number | null;
};

/**
 * Upsert city assortment only. Legacy price columns are left untouched so
 * historical DB values remain until a later cleanup — they are not sold from.
 */
export async function upsertProductCityStock(
  productId: string,
  entries: CityStockWrite[],
) {
  for (const entry of entries) {
    await prisma.productCityAvailability.upsert({
      where: {
        productId_cityId: {
          productId,
          cityId: entry.cityId,
        },
      },
      create: {
        productId,
        cityId: entry.cityId,
        available: entry.available,
        priceOverride: null,
        priceSm: null,
        priceMd: null,
        priceLg: null,
        priceGrand: null,
      },
      update: {
        available: entry.available,
      },
    });
  }
}

export function parseOptionalVnd(raw: FormDataEntryValue | null): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

export { baseSizePrices, citySizePrices };
