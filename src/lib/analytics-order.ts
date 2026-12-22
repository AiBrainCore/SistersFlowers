import { prisma } from "@/lib/db";

export async function analyticsItemsForOrder(
  items: Array<{
    slug: string;
    name: string;
    price: number;
    qty: number;
    size?: string | null;
  }>,
) {
  const slugs = [...new Set(items.map((item) => item.slug).filter(Boolean))];
  const products =
    slugs.length > 0
      ? await prisma.product.findMany({
          where: { slug: { in: slugs } },
          select: { slug: true, sku: true },
        })
      : [];
  const skuBySlug = new Map(products.map((row) => [row.slug, row.sku]));
  return items.map((item) => ({
    sku: skuBySlug.get(item.slug),
    slug: item.slug,
    name: item.name,
    price: item.price,
    qty: item.qty,
    size: item.size || undefined,
  }));
}
