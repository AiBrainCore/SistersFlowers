import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chooseIvoryOffer,
  detectIvoryCityMention,
  parseIvorySearch,
  productMatchesSearch,
  rankIvoryProducts,
} from "./search";
import { detectIvoryLanguage } from "./language";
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

  it("keeps the three live questions and rejects the yellow basket for red", () => {
    const viBuy = parseIvorySearch("minh can mua 1 bo hoa mau do");
    assert.equal(viBuy.color, "red");
    assert.equal(viBuy.productType, "bouquet");
    const viAsk = parseIvorySearch("co bo hoa mau do khong a");
    assert.equal(viAsk.color, "red");
    const basket = parseIvorySearch("i need basket red for about 900k in Da Nang");
    assert.equal(basket.color, "red");
    assert.equal(basket.productType, "flower-basket");
    assert.equal(basket.city, "danang");
    assert.equal(basket.budgetMaxVnd, 900_000);
    assert.equal(basket.budgetMode, "about");

    const yellow: Product = {
      ...rose,
      slug: "basket-img-0987",
      sku: "SF-0987",
      price: 750_000,
      accent: "rose",
      productType: "flower-basket",
      names: {
        en: "Yellow Celebration Flower Basket",
        vi: "Giỏ hoa chúc mừng màu vàng",
      },
      story: {
        en: "This basket features roses and gerberas.",
        vi: "Hãy gửi tặng món quà này để làm bừng sáng ngày của ai đó!",
      },
      blurb: {
        en: "Discover the bright yellow celebration flower basket.",
        vi: "Khám phá giỏ hoa chúc mừng màu vàng tươi.",
      },
    };
    const red: Product = {
      ...yellow,
      slug: "basket-img-0960",
      sku: "SF-0960",
      price: 600_000,
      names: {
        en: "Red Rose Congratulations Basket",
        vi: "Giỏ hoa hồng đỏ chúc mừng",
      },
      story: { en: "A red rose basket.", vi: "Giỏ hoa hồng đỏ." },
    };
    assert.equal(productMatchesSearch(yellow, basket), false);
    assert.equal(productMatchesSearch(red, basket), true);
    assert.deepEqual(
      rankIvoryProducts([yellow, red], basket).map((product) => product.sku),
      ["SF-0960"],
    );
  });

  it("sorts an about budget by closeness and keeps under as a ceiling", () => {
    const near: Product = {
      ...rose,
      slug: "near",
      sku: "SF-NEAR",
      price: 850_000,
      names: { en: "Red rose near", vi: "Hoa hồng đỏ gần" },
      sizePrices: { sm: 450_000, md: 600_000, lg: 850_000 },
    };
    const far: Product = {
      ...near,
      slug: "far",
      sku: "SF-FAR",
      price: 450_000,
      sizePrices: { sm: 450_000, md: 520_000, lg: 580_000 },
    };
    const over: Product = {
      ...near,
      slug: "over",
      sku: "SF-OVER",
      price: 950_000,
      sizePrices: { sm: 950_000, md: 1_100_000, lg: 1_300_000 },
    };
    const about = parseIvorySearch("red rose about 900k");
    assert.equal(about.budgetMode, "about");
    assert.equal(chooseIvoryOffer(near, about)?.size, "lg");
    assert.equal(chooseIvoryOffer(near, about)?.priceVnd, 850_000);
    assert.deepEqual(
      rankIvoryProducts([far, near, over], about).map((product) => product.sku),
      ["SF-NEAR", "SF-FAR"],
    );
    const under = parseIvorySearch("red rose under 500k");
    assert.equal(under.budgetMode, "max");
    assert.equal(productMatchesSearch(near, under), true);
    assert.equal(chooseIvoryOffer(near, under)?.size, "sm");
    assert.equal(productMatchesSearch(over, under), false);
  });

  it("detects a clear language and ignores skus, numbers, and short unclear words", () => {
    assert.equal(detectIvoryLanguage("xin chao", "en").locale, "vi");
    assert.equal(detectIvoryLanguage("minh can mua 1 bo hoa mau do", "en").locale, "vi");
    assert.equal(detectIvoryLanguage("i need basket red for about 900k in Da Nang", "vi").locale, "en");
    assert.equal(detectIvoryLanguage("Мне нужен красный букет", "en").locale, "ru");
    assert.equal(detectIvoryLanguage("빨간 꽃다발 찾아 주세요", "en").locale, "ko");
    assert.equal(detectIvoryLanguage("我想要红色花束", "en").locale, "zh");
    assert.equal(detectIvoryLanguage("SF-0960", "en").clear, false);
    assert.equal(detectIvoryLanguage("900k", "ru").locale, "ru");
    assert.equal(detectIvoryLanguage("ok", "ko").locale, "ko");
    assert.equal(detectIvoryLanguage("ok", "ko").clear, false);
  });

  it("reads one studio name and ignores a reply that names both", () => {
    assert.equal(detectIvoryCityMention("Da Lat"), "dalat");
    assert.equal(detectIvoryCityMention("Đà Nẵng"), "danang");
    assert.equal(detectIvoryCityMention("달랏"), "dalat");
    assert.equal(detectIvoryCityMention("Da Nang or Da Lat"), null);
  });
});
