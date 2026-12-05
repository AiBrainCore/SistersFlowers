import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildProductMetaDescription } from "@/lib/seo";

describe("buildProductMetaDescription", () => {
  it("keeps a strong locale product blurb and stays within 160 chars", () => {
    const out = buildProductMetaDescription({
      name: "优雅橙玫瑰花束",
      seoDescription: "发现优雅的橙玫瑰花束，适合生日与祝贺。",
      deliveryHint: "岘港鲜花配送 · 大叻鲜花配送",
    });
    assert.match(out, /橙玫瑰/);
    assert.ok(out.length <= 160);
    assert.ok(out.length >= 20);
  });

  it("prefixes the product name when the blurb omits it", () => {
    const out = buildProductMetaDescription({
      name: "Pastel Rose Bouquet",
      blurb: "Perfect for birthdays and congratulations.",
      deliveryHint: "Flower delivery in Da Nang · Flower delivery in Da Lat",
    });
    assert.match(out, /^Pastel Rose Bouquet/);
    assert.match(out, /birthdays/i);
  });

  it("falls back to the product name when copy is empty", () => {
    const out = buildProductMetaDescription({
      name: "Romantic Pink Rose Bouquet",
    });
    assert.equal(out, "Romantic Pink Rose Bouquet");
  });
});
