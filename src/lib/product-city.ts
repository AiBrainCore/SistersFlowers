import { prisma } from "@/lib/db";
import type { Product } from "@/data/products";
import { ensureNetworkLocations } from "@/lib/locations";
import {
  baseSizePrices,
  citySizePrices,
  minOfferedPrice,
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
  priceOverride: number | null;
  sizePrices: SizePriceMap;
};

/** Effective shop list price for a city (min size or legacy override). */
export function resolveCityPrice(
  product: Pick<Product, "price" | "sizePrices" | "cityStock">,
  citySlug: string | undefined | null,
): number {
  if (!citySlug || !product.cityStock?.length) {
    return minOfferedPrice(product.sizePrices, undefined, product.price);
  }
  const row = product.cityStock.find((s) => s.citySlug === citySlug);
  if (!row) {
    return minOfferedPrice(product.sizePrices, undefined, product.price);
  }
  const legacy =
    row.priceOverride != null && Number.isFinite(row.priceOverride)
      ? row.priceOverride
      : product.price;
  return minOfferedPrice(product.sizePrices, row.sizePrices, legacy);
}

export function withCityPrice(
  product: Product,
  citySlug: string | undefined | null,
): Product {
  return {
    ...product,
    price: resolveCityPrice(product, citySlug),
  };
}

/** Map of productId → priceOverride (null = use base). Legacy helper. */
export async function getCityPriceOverrideMap(
  cityId: string,
): Promise<Map<string, number | null>> {
  const rows = await prisma.productCityAvailability.findMany({
    where: { cityId },
    select: {
      productId: true,
      priceOverride: true,
      priceSm: true,
      priceMd: true,
      priceLg: true,
      priceGrand: true,
    },
  });
  return new Map(
    rows.map((r) => {
      const citySizes = citySizePrices(r);
      const hasSize = Object.values(citySizes).some((v) => v != null && v > 0);
      if (hasSize) {
        // Signal "use size matrix" by keeping null — applyOverrideMap uses full product.
        return [r.productId, r.priceOverride];
      }
      return [r.productId, r.priceOverride];
    }),
  );
}

export function applyOverrideMap(
  product: Product,
  overrides: Map<string, number | null> | null,
  citySlug?: string | null,
): Product {
  if (citySlug) {
    return withCityPrice(product, citySlug);
  }
  if (!overrides || !product.id) {
    return {
      ...product,
      price: minOfferedPrice(product.sizePrices, undefined, product.price),
    };
  }
  const override = overrides.get(product.id);
  const legacy =
    override != null && Number.isFinite(override) ? override : product.price;
  const cityRow = product.cityStock?.find((s) => s.cityId);
  return {
    ...product,
    price: minOfferedPrice(product.sizePrices, cityRow?.sizePrices, legacy),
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

export type NetworkSalePrices = {
  price: number;
  priceSm?: number | null;
  priceMd?: number | null;
  priceLg?: number | null;
};

/**
 * Checkout charges city override / city size when set — even if lower than the
 * network Sale the admin just raised. Drop city amounts that are still below
 * the matching network Sale so a raise actually applies at checkout.
 * Keeps intentional city prices that are ≥ the network Sale.
 */
export function scrubUnderpricedCityWrites(
  entries: CityStockWrite[],
  base: NetworkSalePrices,
  usesLadder: boolean,
): CityStockWrite[] {
  const scrub = (city: number | null | undefined, network: number | null | undefined) => {
    if (city == null || !Number.isFinite(city) || city <= 0) return null;
    if (network != null && Number.isFinite(network) && network > 0 && city < network) {
      return null;
    }
    return Math.round(city);
  };

  return entries.map((entry) => {
    if (usesLadder) {
      return {
        ...entry,
        // Ladder products charge size cells; legacy override must not undercut.
        priceOverride: scrub(entry.priceOverride, base.price),
        priceSm: scrub(entry.priceSm, base.priceSm ?? null),
        priceMd: scrub(entry.priceMd, base.priceMd ?? null),
        priceLg: scrub(entry.priceLg, base.priceLg ?? null),
        priceGrand: null,
      };
    }
    return {
      ...entry,
      priceOverride: scrub(entry.priceOverride, base.price),
      priceSm: null,
      priceMd: null,
      priceLg: null,
      priceGrand: null,
    };
  });
}

/** True when any city still charges less than the matching network Sale. */
export function cityChargesBelowNetwork(
  cityStock:
    | {
        citySlug?: string;
        priceOverride?: number | null;
        sizePrices?: SizePriceMap;
      }[]
    | undefined,
  base: NetworkSalePrices & { sizePrices?: SizePriceMap },
  usesLadder: boolean,
): string | null {
  if (!cityStock?.length) return null;
  for (const row of cityStock) {
    if (usesLadder) {
      for (const size of ["sm", "md", "lg"] as const) {
        const cityP = row.sizePrices?.[size];
        const networkP = base.sizePrices?.[size] ?? null;
        if (
          cityP != null &&
          cityP > 0 &&
          networkP != null &&
          networkP > 0 &&
          cityP < networkP
        ) {
          return `${row.citySlug || "city"} ${size}<base`;
        }
      }
      const legacy = row.priceOverride;
      if (
        legacy != null &&
        legacy > 0 &&
        base.price > 0 &&
        legacy < base.price
      ) {
        return `${row.citySlug || "city"}<base`;
      }
    } else if (
      row.priceOverride != null &&
      row.priceOverride > 0 &&
      base.price > 0 &&
      row.priceOverride < base.price
    ) {
      return `${row.citySlug || "city"}<base`;
    }
  }
  return null;
}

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
        priceOverride: entry.priceOverride,
        priceSm: entry.priceSm,
        priceMd: entry.priceMd,
        priceLg: entry.priceLg,
        priceGrand: entry.priceGrand,
      },
      update: {
        available: entry.available,
        priceOverride: entry.priceOverride,
        priceSm: entry.priceSm,
        priceMd: entry.priceMd,
        priceLg: entry.priceLg,
        priceGrand: entry.priceGrand,
      },
    });
  }
}

/**
 * One-shot repair: clear city amounts that still undercut each product's
 * network Sale so checkout cannot keep charging pre-raise prices.
 */
export async function scrubAllUnderpricedCityPrices(): Promise<number> {
  const { productUsesSizeLadder } = await import("@/lib/product-sizes");
  const products = await prisma.product.findMany({
    select: {
      id: true,
      price: true,
      priceSm: true,
      priceMd: true,
      priceLg: true,
      productType: true,
      cityStock: {
        select: {
          id: true,
          cityId: true,
          available: true,
          priceOverride: true,
          priceSm: true,
          priceMd: true,
          priceLg: true,
          priceGrand: true,
        },
      },
    },
  });

  let touched = 0;
  for (const product of products) {
    if (!product.cityStock.length) continue;
    const usesLadder = productUsesSizeLadder(product.productType);
    const scrubbed = scrubUnderpricedCityWrites(
      product.cityStock.map((row) => ({
        cityId: row.cityId,
        available: row.available,
        priceOverride: row.priceOverride,
        priceSm: row.priceSm,
        priceMd: row.priceMd,
        priceLg: row.priceLg,
        priceGrand: null,
      })),
      {
        price: product.price,
        priceSm: product.priceSm,
        priceMd: product.priceMd,
        priceLg: product.priceLg,
      },
      usesLadder,
    );

    for (let i = 0; i < product.cityStock.length; i++) {
      const before = product.cityStock[i];
      const after = scrubbed[i];
      const changed =
        before.priceOverride !== after.priceOverride ||
        before.priceSm !== after.priceSm ||
        before.priceMd !== after.priceMd ||
        before.priceLg !== after.priceLg;
      if (!changed) continue;
      await prisma.productCityAvailability.update({
        where: { id: before.id },
        data: {
          priceOverride: after.priceOverride,
          priceSm: after.priceSm,
          priceMd: after.priceMd,
          priceLg: after.priceLg,
          priceGrand: null,
        },
      });
      touched += 1;
    }
  }
  return touched;
}

export function parseOptionalVnd(raw: FormDataEntryValue | null): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n);
}

export { baseSizePrices, citySizePrices };
