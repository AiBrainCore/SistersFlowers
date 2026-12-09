import type { ProductGalleryImage } from "@/components/product-gallery";

const CHRISTMAS_TREE_SLUG = "decorated-christmas-tree";

const CHRISTMAS_TREE_GALLERY = [
  {
    src: "/catalog/christmas-trees/01.webp",
    fallback: "/catalog/christmas-trees/01.jpg",
  },
  {
    src: "/catalog/christmas-trees/02.webp",
    fallback: "/catalog/christmas-trees/02.jpg",
  },
  {
    src: "/catalog/christmas-trees/03.webp",
    fallback: "/catalog/christmas-trees/03.jpg",
  },
  {
    src: "/catalog/christmas-trees/04.webp",
    fallback: "/catalog/christmas-trees/04.jpg",
  },
] as const;

function isChristmasTreeProduct(input: {
  slug?: string | null;
  productType?: string | null;
  image?: string | null;
}): boolean {
  const slug = input.slug?.trim().toLowerCase() || "";
  const type = input.productType?.trim().toLowerCase() || "";
  const image = input.image?.trim().toLowerCase() || "";
  return (
    slug === CHRISTMAS_TREE_SLUG ||
    type === "christmas-tree" ||
    image.includes("/catalog/christmas-trees/")
  );
}

/**
 * PDP slides: primary first (stable — never random), then extras when known.
 * Catalog cards / OG / cart keep using product.image only.
 */
export function productGalleryImages(input: {
  slug?: string | null;
  productType?: string | null;
  image: string;
  imageFallback?: string | null;
  alt: string;
}): ProductGalleryImage[] {
  const alt = input.alt.trim() || "Product photo";

  if (isChristmasTreeProduct(input)) {
    return CHRISTMAS_TREE_GALLERY.map((shot, index) => ({
      src: shot.src,
      fallback: shot.fallback,
      alt: index === 0 ? alt : `${alt} (${index + 1})`,
    }));
  }

  const primary = input.image?.trim();
  if (!primary) return [];

  return [
    {
      src: primary,
      fallback: input.imageFallback || null,
      alt,
    },
  ];
}
