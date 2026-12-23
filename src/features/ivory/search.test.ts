import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseIvorySearch, productMatchesSearch } from "./search";
import type { Product } from "@/data/products";

const rose: Product = {
  slug: "hong-tron",
  sku: "SF-SEED-005",
  price: 650000,
  image: "/bouquets/shown/w-01.jpg",
  accent: "rose",
  names: { en: "Round blush", vi: "Hồng tròn 1m" },
  tags: { en: "", vi: "" },
  blurb: { en: "", vi: "" },
  story: { en: "", vi: "" },
  published: true,
  productType: "bouquet",
  categories: [{ id: "1", slug: "birthday", nameEn: "Birthday", nameVi: "Sinh nhật", sortOrder: 1 }],
};

describe("ivory search", () => {
  it("keeps rose, budget, sku, and city separate", () => {
    const parsed = parseIvorySearch("rose under 500k in Da Lat");
    assert.equal(parsed.flower, "rose");
    assert.equal(parsed.budgetMaxVnd, 500_000);
    assert.equal(parsed.city, "dalat");
    assert.equal(parseIvorySearch("SF-SEED-005").sku, "SF-SEED-005");
    assert.equal(parseIvorySearch("Hoa hồng sinh nhật").flower, "rose");
    assert.equal(parseIvorySearch("Hoa hồng sinh nhật").occasion, "birthday");
  });

  it("does not treat a rose above budget as an exact match", () => {
    const request = parseIvorySearch("rose under 500k");
    assert.equal(productMatchesSearch(rose, request), false);
    assert.equal(productMatchesSearch(rose, request, { ignoreBudget: true }), true);
    const mixed: Product = {
      ...rose,
      slug: "tot-nghiep",
      sku: "SF-SEED-003",
      price: 450000,
      accent: "blush",
      names: { en: "Graduation mix", vi: "Hoa tốt nghiệp" },
      story: { en: "", vi: "Bó mix. Không bán cành." },
    };
    assert.equal(productMatchesSearch(mixed, parseIvorySearch("rose")), false);
  });
});
