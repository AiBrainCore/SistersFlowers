export type OrderItemImageSource = {
  image?: string | null;
  slug?: string | null;
  name?: string | null;
  media?: { url: string; sortOrder: number }[] | null;
};

export type CatalogImageCandidate = {
  slug: string;
  sku: string;
  nameVi: string;
  nameEn: string;
  nameRu?: string;
  nameKo?: string;
  nameZh?: string;
  image: string;
};

function clean(value: string | null | undefined) {
  return (value || "").trim();
}

export function orderItemStoredImage(item: OrderItemImageSource) {
  const stored = clean(item.image);
  if (stored) return stored;
  const media = [...(item.media || [])].sort((a, b) => a.sortOrder - b.sortOrder);
  return clean(media[0]?.url);
}

export function catalogImageForOrderItem(
  item: OrderItemImageSource,
  catalog: CatalogImageCandidate[],
) {
  const slug = clean(item.slug);
  if (slug && !slug.startsWith("studio-line-")) {
    const bySlug = catalog.find(
      (product) => product.slug === slug || product.sku === slug,
    );
    if (bySlug?.image) return bySlug.image;
  }

  const name = clean(item.name).toLowerCase();
  if (!name) return "";
  const matches = catalog.filter((product) => {
    const names = [product.nameVi, product.nameEn, product.nameRu, product.nameKo, product.nameZh, product.sku, product.slug]
      .map((value) => clean(value).toLowerCase())
      .filter(Boolean);
    return names.includes(name);
  });
  return matches.length === 1 ? clean(matches[0]?.image) : "";
}

export function resolveOrderItemImage(
  item: OrderItemImageSource,
  catalog: CatalogImageCandidate[] = [],
) {
  return orderItemStoredImage(item) || catalogImageForOrderItem(item, catalog);
}
