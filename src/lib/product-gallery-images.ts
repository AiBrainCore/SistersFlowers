import type { ProductGalleryImage } from "@/components/product-gallery";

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

/**
 * PDP slides: primary first (stable — never random), then extras when known.
 * Catalog cards / OG / cart keep using product.image only.
 */
export function productGalleryImages(input: {
  productType: string;
  image: string;
  imageFallback?: string | null;
  alt: string;
}): ProductGalleryImage[] {
  const alt = input.alt.trim() || "Product photo";

  if (input.productType === "christmas-tree") {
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
