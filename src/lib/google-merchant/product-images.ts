import { PUBLIC_SITE_ORIGIN } from "@/lib/seo";
import { productGalleryImages } from "@/lib/product-gallery-images";

function absolute(url: string) {
  const raw = url.trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${PUBLIC_SITE_ORIGIN}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

function imageStem(url: string) {
  return url.split(/[?#]/)[0].replace(/\.(webp|jpe?g|png)$/i, "");
}

/** Extra gallery frames only. A JPEG fallback of the same photo is not another view. */
export function merchantAdditionalImages(product: {
  slug?: string | null;
  productType?: string | null;
  image: string;
  imageFallback?: string | null;
}) {
  const primary = absolute(product.image);
  const fallbackStem = product.imageFallback ? imageStem(absolute(product.imageFallback)) : "";
  const primaryStem = imageStem(primary);
  const seen = new Set([primary, primaryStem, fallbackStem].filter(Boolean));
  const extras: string[] = [];
  for (const frame of productGalleryImages({
    slug: product.slug,
    productType: product.productType,
    image: product.image,
    imageFallback: product.imageFallback,
    alt: "Product photo",
  })) {
    const url = absolute(frame.src);
    const stem = imageStem(url);
    if (!url || seen.has(url) || seen.has(stem)) continue;
    seen.add(url);
    seen.add(stem);
    extras.push(url);
  }
  return extras;
}
