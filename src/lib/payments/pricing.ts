import { prisma } from "@/lib/db";
import { getNetworkSellPrice } from "@/lib/network-pricing";
import type { CheckoutItem } from "@/lib/orders";
import {
  listActivePromotions,
  pickPromotion,
  promoteNetworkPrice,
} from "@/lib/promotions";

export type PricedCheckoutItem = CheckoutItem & {
  price: number;
  serverPrice: number;
  priceAdjusted: boolean;
};

/**
 * Recalculate line prices from network Product columns + active Promotion %.
 * Never trusts client amounts. Never uses city price overrides.
 * Rejects unsellable / missing sizes (no list-price fallback for a size).
 */
export async function repriceCheckoutItems(input: {
  items: CheckoutItem[];
  citySlug?: string | null;
}): Promise<
  | { ok: true; items: PricedCheckoutItem[]; subtotal: number }
  | { ok: false; error: string }
> {
  if (!input.items.length) {
    return { ok: false, error: "Cart is empty" };
  }

  const [city, promos] = await Promise.all([
    input.citySlug
      ? prisma.city.findUnique({ where: { slug: input.citySlug } })
      : Promise.resolve(null),
    listActivePromotions(),
  ]);

  const priced: PricedCheckoutItem[] = [];

  for (const item of input.items) {
    const qty = Math.max(1, Math.round(item.qty) || 1);

    if (item.kind === "addon") {
      const addon = await prisma.addon.findFirst({
        where: { slug: item.slug, active: true },
      });
      if (!addon) {
        return {
          ok: false,
          error: `Unavailable extra: ${item.name || item.slug}`,
        };
      }
      const serverPrice = Math.round(addon.price);
      if (!(serverPrice > 0)) {
        return {
          ok: false,
          error: `Invalid price for extra: ${item.name || item.slug}`,
        };
      }
      priced.push({
        ...item,
        qty,
        name: item.name || addon.nameEn,
        image: item.image || addon.image || "",
        price: serverPrice,
        serverPrice,
        priceAdjusted: serverPrice !== Math.round(item.price),
        addonKind: (addon.kind === "partner" ? "partner" : "extra") as
          | "extra"
          | "partner",
        partnerName: addon.partnerName || item.partnerName,
        commissionPercent: addon.commissionPercent ?? item.commissionPercent,
        validityDays: addon.validityDays ?? item.validityDays,
      });
      continue;
    }

    const product = await prisma.product.findFirst({
      where: { slug: item.slug, published: true },
      include: {
        cityStock: city ? { where: { cityId: city.id }, take: 1 } : false,
        categories: { select: { categoryId: true } },
      },
    });
    if (!product) {
      return {
        ok: false,
        error: `Unavailable product: ${item.name || item.slug}`,
      };
    }

    const cityRow =
      Array.isArray(product.cityStock) && product.cityStock[0]
        ? product.cityStock[0]
        : null;
    if (cityRow && cityRow.available === false) {
      return {
        ok: false,
        error: `Not available in this city: ${item.name || item.slug}`,
      };
    }

    const networkPrice = getNetworkSellPrice(product, item.size);
    if (networkPrice == null) {
      return {
        ok: false,
        error: item.size
          ? `Size not available: ${item.name || item.slug} (${item.size})`
          : `Invalid price for: ${item.name || item.slug}`,
      };
    }

    const promo = pickPromotion(promos, {
      productId: product.id,
      categoryIds: product.categories.map((c) => c.categoryId),
      cityId: city?.id ?? null,
    });
    const serverPrice = promoteNetworkPrice(networkPrice, promo).price;

    priced.push({
      ...item,
      qty,
      size: item.size,
      name: item.name || product.nameEn,
      image: item.image || product.image || "",
      price: serverPrice,
      serverPrice,
      priceAdjusted: serverPrice !== Math.round(item.price),
    });
  }

  const subtotal = priced.reduce((sum, i) => sum + i.price * i.qty, 0);
  return { ok: true, items: priced, subtotal };
}
