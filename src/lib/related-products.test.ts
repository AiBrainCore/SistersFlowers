import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  rankRelatedPool,
  rotateRelatedPick,
  scoreRelatedProduct,
  type RelatedSignals,
} from "./related-products";

const seed: RelatedSignals = {
  slug: "red-rose",
  sku: "SF-100",
  productType: "bouquet",
  price: 800_000,
  accent: "rose",
  categorySlugs: ["birthday"],
  flowerSlugs: ["rose"],
  colorSlugs: ["red"],
};

function item(partial: Partial<RelatedSignals> & { slug: string }): RelatedSignals {
  return {
    productType: "bouquet",
    price: 800_000,
    categorySlugs: [],
    flowerSlugs: [],
    colorSlugs: [],
    ...partial,
  };
}

describe("related products", () => {
  it("ranks type, flower, color, occasion, and nearby price above a distant mismatch", () => {
    const close = item({
      slug: "close-red-rose",
      sku: "SF-101",
      flowerSlugs: ["rose"],
      colorSlugs: ["red"],
      categorySlugs: ["birthday"],
      price: 820_000,
    });
    const far = item({
      slug: "far-lily-basket",
      sku: "SF-202",
      productType: "flower-basket",
      flowerSlugs: ["lily"],
      colorSlugs: ["white"],
      categorySlugs: ["funeral"],
      price: 2_400_000,
    });
    assert.ok(scoreRelatedProduct(seed, close) > scoreRelatedProduct(seed, far));
    assert.deepEqual(
      rankRelatedPool(seed, [far, close], 15).map((row) => row.slug),
      ["close-red-rose", "far-lily-basket"],
    );
  });

  it("drops the current product, duplicate slugs, and duplicate SKUs", () => {
    const pool = rankRelatedPool(seed, [
      seed,
      item({ slug: "red-rose", sku: "SF-999" }),
      item({ slug: "copy-a", sku: "SF-100" }),
      item({ slug: "copy-b", sku: "SF-101" }),
      item({ slug: "copy-b", sku: "SF-102" }),
      item({ slug: "other", sku: "SF-101" }),
    ]);
    assert.deepEqual(
      pool.map((row) => row.slug),
      ["copy-b"],
    );
  });

  it("keeps the pool between the available matches and 20", () => {
    const candidates = Array.from({ length: 30 }, (_, index) =>
      item({
        slug: `item-${String(index).padStart(2, "0")}`,
        sku: `SF-${index}`,
        price: 800_000 + index * 1000,
      }),
    );
    const pool = rankRelatedPool(seed, candidates, 18);
    assert.equal(pool.length, 18);
    assert.equal(new Set(pool.map((row) => row.slug)).size, 18);
  });

  it("rotates four picks on refresh and stays inside the ranked pool", () => {
    const pool = Array.from({ length: 18 }, (_, index) => `p${index}`);
    const first = rotateRelatedPick(pool, 4, 10);
    const refreshed = rotateRelatedPick(pool, 4, 11);
    assert.equal(first.length, 4);
    assert.equal(refreshed.length, 4);
    assert.notDeepEqual(first, refreshed);
    for (const slug of [...first, ...refreshed]) assert.ok(pool.includes(slug));
    assert.deepEqual(rotateRelatedPick(["a", "b"], 4, 3), ["a", "b"]);
  });
});
