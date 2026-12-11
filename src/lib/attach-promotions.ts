import type { Product } from "@/data/products";
import {
  categoryIdsOfProduct,
  listActivePromotions,
  pickPromotion,
  type ActivePromotion,
} from "@/lib/promotions";
import { prisma } from "@/lib/db";

export async function resolveCityId(
  citySlug?: string | null,
): Promise<string | null> {
  if (!citySlug) return null;
  const city = await prisma.city.findUnique({
    where: { slug: citySlug },
    select: { id: true },
  });
  return city?.id ?? null;
}

export function attachPromoPercent(
  product: Product,
  promos: ActivePromotion[],
  cityId?: string | null,
): Product {
  if (!product.id || !promos.length) {
    return { ...product, promoPercentOff: null };
  }
  const match = pickPromotion(promos, {
    productId: product.id,
    categoryIds: categoryIdsOfProduct(product),
    cityId,
  });
  return {
    ...product,
    promoPercentOff: match?.percentOff ?? null,
  };
}

export function attachPromosToProducts(
  products: Product[],
  promos: ActivePromotion[],
  cityId?: string | null,
): Product[] {
  if (!promos.length) {
    return products.map((p) => ({ ...p, promoPercentOff: null }));
  }
  return products.map((p) => attachPromoPercent(p, promos, cityId));
}

/** Load active promos + city id, stamp products for storefront cards/PDP. */
export async function withActivePromotions(
  products: Product[],
  citySlug?: string | null,
): Promise<Product[]> {
  const [promos, cityId] = await Promise.all([
    listActivePromotions(),
    resolveCityId(citySlug),
  ]);
  return attachPromosToProducts(products, promos, cityId);
}

export async function withActivePromotion(
  product: Product,
  citySlug?: string | null,
): Promise<Product> {
  const [out] = await withActivePromotions([product], citySlug);
  return out ?? { ...product, promoPercentOff: null };
}
