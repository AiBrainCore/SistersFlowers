import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { productGalleryImages } from "./product-gallery-images";

describe("productGalleryImages", () => {
  it("returns 4 Christmas tree slides by slug even if productType is wrong", () => {
    const slides = productGalleryImages({
      slug: "decorated-christmas-tree",
      productType: "bouquet",
      image: "/catalog/christmas-trees/01.webp",
      imageFallback: "/catalog/christmas-trees/01.jpg",
      alt: "Tree",
    });
    assert.equal(slides.length, 4);
    assert.equal(slides[0]?.src, "/catalog/christmas-trees/01.webp");
    assert.equal(slides[3]?.src, "/catalog/christmas-trees/04.webp");
  });

  it("returns a single slide for normal bouquets", () => {
    const slides = productGalleryImages({
      slug: "rose-classic",
      productType: "bouquet",
      image: "/bouquets/shown/w-01.jpg",
      alt: "Rose",
    });
    assert.equal(slides.length, 1);
    assert.equal(slides[0]?.src, "/bouquets/shown/w-01.jpg");
  });
});
