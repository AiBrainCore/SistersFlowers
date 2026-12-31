import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildMerchantDescription,
  merchantProductDetails,
} from "./description";
import { merchantColor, resolveProductFacts } from "./product-facts";

const bouquet = resolveProductFacts({
  sku: "SF-TEST",
  slug: "lily-rose",
  productType: "bouquet",
  nameEn: "Lily rose bouquet",
  nameVi: "Bó hoa ly hồng",
  contentSource: "manual",
  categories: ["birthday", "romance", "bouquet"],
  attributes: [
    { kind: "flower", slug: "lily", confidence: 0.8 },
    { kind: "flower", slug: "rose", confidence: 1 },
    { kind: "color", slug: "pink", confidence: 1 },
    { kind: "color", slug: "white", confidence: 1 },
  ],
  analysis: {
    mainFlowers: ["lily"],
    secondaryFlowers: ["rose", "baby-breath"],
    colors: ["pink", "white", "green"],
    occasions: ["birthday"],
    wrapping: "Wrapped in white paper with a red ribbon.",
    arrangementType: "bouquet",
    confidence: 0.8,
  },
});

describe("product facts", () => {
  it("prefers staff flower and color attributes over analysis", () => {
    assert.deepEqual(bouquet.flowers, ["rose"]);
    assert.deepEqual(bouquet.colors, ["pink", "white"]);
    assert.equal(bouquet.flowerSource, "staff");
    assert.equal(bouquet.colorSource, "staff");
    assert.deepEqual(bouquet.occasions, ["birthday", "romance"]);
  });

  it("does not add flowers from a product name", () => {
    const facts = resolveProductFacts({
      sku: "SF-NAME",
      slug: "name-only",
      productType: "bouquet",
      nameEn: "Rose bouquet",
      nameVi: "Bó hoa hồng",
      categories: ["romance"],
      attributes: [],
      analysis: null,
    });
    assert.deepEqual(facts.flowers, []);
    assert.ok(facts.issues.includes("missing_flowers"));
  });

  it("keeps funeral stands on condolences and records the conflict", () => {
    const facts = resolveProductFacts({
      sku: "SF-1786",
      slug: "stand-funeral-img-1786",
      productType: "stand-funeral",
      nameEn: "Elegant Yellow Rose Stand",
      nameVi: "Kệ hoa hồng vàng sang trọng",
      categories: ["congratulations", "stand-funeral", "wedding"],
      attributes: [{ kind: "flower", slug: "rose", confidence: 0.85 }],
      analysis: {
        mainFlowers: ["rose"],
        secondaryFlowers: [],
        colors: ["yellow"],
        occasions: ["wedding", "congratulations"],
        wrapping: "Elegant white wrapping with a ribbon.",
        arrangementType: "bouquet",
        confidence: 0.85,
      },
    });
    assert.deepEqual(facts.occasions, ["condolences"]);
    assert.ok(facts.issues.includes("funeral_occasion_conflict"));
    assert.equal(facts.googleProductCategory.includes("Fresh Cut Flowers"), true);
  });

  it("proposes a plant category for a succulent without inventing flowers", () => {
    const facts = resolveProductFacts({
      sku: "SF-0391",
      slug: "basket-img-0391",
      productType: "flower-basket",
      nameEn: "Succulent vase",
      nameVi: "Chậu sen đá",
      contentSource: "manual",
      categories: ["congratulations", "flower-basket"],
      attributes: [{ kind: "color", slug: "green", confidence: 1 }],
      analysis: {
        mainFlowers: [],
        secondaryFlowers: [],
        colors: ["green"],
        occasions: ["congratulations"],
        wrapping: "Decorative box with a message",
        arrangementType: "flower-box",
        confidence: 0.9,
      },
    });
    assert.equal(facts.succulent, true);
    assert.deepEqual(facts.flowers, []);
    assert.match(facts.proposedGoogleProductCategory || "", /Potted Houseplants/);
  });
});

describe("buildMerchantDescription", () => {
  it("uses the same facts in every language", () => {
    const texts = (["vi", "en", "ru", "ko", "zh"] as const).map((locale) =>
      buildMerchantDescription({ locale, facts: bouquet, size: "md" }),
    );
    for (const text of texts) {
      assert.ok(text.length > 20);
      assert.doesNotMatch(text, /Order now|Đặt ngay|khám phá|Discover/i);
      assert.doesNotMatch(text, /Loại:|Type:|Contents:|Nội dung:/);
    }
    assert.match(texts[0], /hoa hồng/);
    assert.doesNotMatch(texts[0], /hoa ly|baby breath/);
    assert.match(texts[1], /roses/);
    assert.doesNotMatch(texts[1], /lilies|baby's breath/);
    assert.equal(merchantColor(bouquet.colors, "en"), "Pink/White");
    assert.equal(merchantColor(bouquet.colors, "vi"), "Hồng/Trắng");
  });

  it("describes a succulent without cut flowers", () => {
    const facts = resolveProductFacts({
      sku: "SF-0391",
      slug: "basket-img-0391",
      productType: "flower-basket",
      nameEn: "Succulent vase",
      nameVi: "Chậu sen đá",
      categories: ["congratulations"],
      attributes: [],
      analysis: {
        mainFlowers: [],
        secondaryFlowers: [],
        colors: ["green"],
        occasions: ["congratulations"],
        wrapping: "Decorative box with a message",
        arrangementType: "flower-box",
        confidence: 0.9,
      },
    });
    const vi = buildMerchantDescription({ locale: "vi", facts });
    assert.match(vi, /sen đá/);
    assert.doesNotMatch(vi, /hoa hồng|bó hoa/);
  });

  it("labels the Christmas tree without prices or delivery copy", () => {
    const facts = resolveProductFacts({
      sku: "SF-XMAS-TREE",
      slug: "decorated-christmas-tree",
      productType: "christmas-tree",
      nameEn: "Decorated Christmas pine tree",
      nameVi: "Cây thông Noel trang trí sẵn",
      categories: ["christmas"],
      attributes: [],
      analysis: null,
    });
    const vi = buildMerchantDescription({ locale: "vi", facts, size: "sm" });
    assert.match(vi, /Cây thông Noel/);
    assert.match(vi, /Nhỏ/);
    assert.doesNotMatch(vi, /900|giao|Sisters Flowers/i);
    assert.match(facts.proposedGoogleProductCategory || "", /Trees/);
  });

  it("exposes flowers and occasions as product details", () => {
    const details = merchantProductDetails(bouquet, "en");
    assert.equal(details.find((row) => row.name === "Flowers")?.value, "roses");
    assert.equal(details.find((row) => row.name === "Flowers")?.section, "Product");
    assert.match(details.find((row) => row.name === "Occasion")?.value || "", /birthday/);
    assert.match(buildMerchantDescription({ locale: "ru", facts: bouquet }), /роз/);
  });
});

describe("product lifecycle facts", () => {
  const created = {
    sku: "SF-NEW",
    slug: "new-rose",
    productType: "bouquet",
    nameEn: "Rose bouquet",
    nameVi: "Bó hoa hồng",
    contentSource: "manual",
    categories: ["birthday"],
    attributes: [
      { kind: "flower", slug: "rose", confidence: 1 },
      { kind: "color", slug: "red", confidence: 1 },
    ],
    analysis: null,
  };

  it("uses the same facts after create, import, duplicate, and reprocessing", () => {
    const first = resolveProductFacts(created);
    const imported = resolveProductFacts({ ...created, sku: "SF-IMPORT" });
    const duplicate = resolveProductFacts({ ...created, sku: "SF-COPY", slug: "new-rose-copy" });
    const again = resolveProductFacts(created);
    assert.deepEqual(first.flowers, ["rose"]);
    assert.deepEqual(imported.flowers, first.flowers);
    assert.deepEqual(duplicate.colors, first.colors);
    assert.deepEqual(again, first);
    for (const locale of ["vi", "en", "ru", "ko", "zh"] as const) {
      const text = buildMerchantDescription({ locale, facts: first });
      assert.equal(text, buildMerchantDescription({ locale, facts: again }));
      assert.ok(text.length > 10);
    }
  });

  it("updates every language after a staff color edit and keeps locked facts stable", () => {
    const before = resolveProductFacts(created);
    const edited = resolveProductFacts({
      ...created,
      contentLocked: true,
      contentSource: "manual",
      attributes: [
        { kind: "flower", slug: "rose", confidence: 1 },
        { kind: "color", slug: "white", confidence: 1 },
      ],
      analysis: {
        mainFlowers: ["lily"],
        secondaryFlowers: [],
        colors: ["pink"],
        occasions: ["wedding"],
        wrapping: "Wrapped in pink paper.",
        arrangementType: "bouquet",
        confidence: 0.8,
      },
    });
    assert.deepEqual(before.colors, ["red"]);
    assert.deepEqual(edited.colors, ["white"]);
    assert.deepEqual(edited.flowers, ["rose"]);
    assert.match(buildMerchantDescription({ locale: "vi", facts: edited }), /trắng/);
    assert.match(buildMerchantDescription({ locale: "en", facts: edited }), /white/);
    assert.match(buildMerchantDescription({ locale: "ru", facts: edited }), /белый/);
    assert.match(buildMerchantDescription({ locale: "ko", facts: edited }), /흰색/);
    assert.match(buildMerchantDescription({ locale: "zh", facts: edited }), /白色/);
    assert.match(buildMerchantDescription({ locale: "en", facts: edited }), /roses in white/);
    assert.match(buildMerchantDescription({ locale: "en", facts: edited }), /suitable for a birthday/);
    assert.doesNotMatch(buildMerchantDescription({ locale: "en", facts: edited }), /lily/);
  });

  it("does not treat AI confidence 1 as a staff confirmation", () => {
    const facts = resolveProductFacts({
      sku: "SF-AI",
      slug: "ai-confidence",
      productType: "bouquet",
      contentSource: "ai",
      categories: ["birthday"],
      attributes: [{ kind: "flower", slug: "rose", confidence: 1 }],
      analysis: {
        mainFlowers: ["lily"],
        secondaryFlowers: [],
        colors: ["pink", "orange", "white", "green"],
        dominantColor: "orange",
        occasions: ["birthday"],
        wrapping: "",
        arrangementType: "bouquet",
        confidence: 1,
      },
    });
    assert.deepEqual(facts.flowers, ["lily"]);
    assert.equal(facts.flowerSource, "analysis");
    assert.deepEqual(facts.colors, ["orange", "pink", "white", "green"]);
    assert.equal(merchantColor(facts.colors, "en"), "Orange/Pink/White");
    assert.match(buildMerchantDescription({ locale: "en", facts }), /orange, pink, white and green|orange, pink, white, and green/);
  });

  it("describes a congratulatory stand when names and analysis agree against a funeral type", () => {
    const facts = resolveProductFacts({
      sku: "SF-1806",
      slug: "stand-funeral-img-1806",
      productType: "stand-funeral",
      nameEn: "Elegant Celebration Flower Stand",
      nameVi: "Kệ hoa chúc mừng sang trọng",
      categories: ["congratulations", "stand-funeral"],
      attributes: [],
      analysis: {
        mainFlowers: ["rose"],
        secondaryFlowers: [],
        colors: ["yellow", "white"],
        occasions: ["congratulations"],
        wrapping: "Elegant black wrapping with a sign.",
        arrangementType: "flower-basket",
        confidence: 0.85,
      },
    });
    assert.deepEqual(facts.occasions, ["congratulations"]);
    assert.equal(facts.productType, "stand-congrats");
    assert.ok(facts.issues.includes("product_type_review"));
    assert.match(buildMerchantDescription({ locale: "en", facts }), /congratulatory stand/);
    assert.doesNotMatch(buildMerchantDescription({ locale: "en", facts }), /condolence/);
    assert.doesNotMatch(buildMerchantDescription({ locale: "en", facts: bouquet }), /elegant|fresh|beautiful|thoughtful/i);
  });

  it("does not treat a lower-confidence AI attribute as a staff fact", () => {
    const facts = resolveProductFacts({
      ...created,
      attributes: [{ kind: "flower", slug: "rose", confidence: 0.8 }],
      analysis: {
        mainFlowers: ["lily"],
        secondaryFlowers: [],
        colors: ["pink"],
        occasions: ["birthday"],
        wrapping: "",
        arrangementType: "bouquet",
        confidence: 0.8,
      },
    });
    assert.deepEqual(facts.flowers, ["lily"]);
    assert.equal(facts.flowerSource, "analysis");
  });
});
