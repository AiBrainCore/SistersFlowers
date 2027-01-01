import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildProductMetaDescription,
  freshFlowerReturnPolicyJsonLd,
  homepageProductListJsonLd,
  localeAlternates,
  BRAND_ENTITY_IDS,
  contactPageJsonLd,
  organizationJsonLd,
  storefrontTitle,
  productBrandJsonLd,
  productJsonLd,
  productOfferJsonLd,
} from "@/lib/seo";
import { BRAND } from "@/lib/brand";
describe("storefrontTitle", () => {
  it("keeps one brand mention and stays usable as an absolute title", () => {
    assert.equal(
      storefrontTitle("Giao hoa Đà Nẵng & Đà Lạt | Sisters Flowers"),
      "Giao hoa Đà Nẵng & Đà Lạt | Sisters Flowers",
    );
    assert.equal(
      storefrontTitle("Bó hoa cẩm tú cầu"),
      "Bó hoa cẩm tú cầu | Sisters Flowers",
    );
  });
});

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

  it("never cuts a word in the middle before a delivery hint", () => {
    const name = "Elegant Red Rose Stand";
    const seoDescription = "Discover the elegant red rose stand, perfect for celebrations. It adds a romantic atmosphere and is suitable for memorable occasions.";
    const hint = "Flower delivery in Da Nang · Flower delivery in Da Lat";
    const result = buildProductMetaDescription({ name, seoDescription, deliveryHint: hint });
    assert.ok(result.length <= 160);
    assert.ok(result.endsWith(hint));
    const head = result.slice(0, -hint.length).trim().replace(/[. …]+$/u, "");
    const words: string[] = (name + ". " + seoDescription).match(/[\p{L}]+/gu) ?? [];
    assert.ok(words.includes(head.match(/[\p{L}]+$/u)?.[0] ?? ""));
  });

  it("retains complete Unicode word boundaries and long copy without hints", () => {
    for (const [name, word] of [
      ["Bó hoa hồng", "trang nhã"], ["Свежие розы", "поздравления"],
      ["장미 꽃다발", "아름다운 꽃다발"], ["新鲜玫瑰", "美丽的花束"],
    ]) {
      const source = name + " " + (word + " ").repeat(50);
      const result = buildProductMetaDescription({name, seoDescription: source});
      assert.ok(result.length <= 160);
      assert.ok(result.startsWith(name));
      assert.ok(result.endsWith("…"));
      assert.ok(!result.includes("�"));
    }
  });

  it("falls back to the product name when copy is empty", () => {
    const out = buildProductMetaDescription({
      name: "Romantic Pink Rose Bouquet",
    });
    assert.equal(out, "Romantic Pink Rose Bouquet");
  });
});

describe("productOfferJsonLd shippingDetails", () => {
  it("includes VN OfferShippingDetails for GSC merchant listing", () => {
    const offer = productOfferJsonLd(
      450000,
      "https://sistersflowers.vn/vi/shop/bouquet-img-0018",
    );
    assert.equal(offer.shippingDetails["@type"], "OfferShippingDetails");
    assert.equal(offer.shippingDetails.shippingDestination.addressCountry, "VN");
    assert.equal(offer.shippingDetails.shippingRate.currency, "VND");
    assert.equal(offer.shippingDetails.shippingRate.value, 30000);
    assert.equal(
      "maxValue" in offer.shippingDetails.shippingRate,
      false,
    );
    assert.equal(offer.shippingDetails.deliveryTime.handlingTime.unitCode, "DAY");
    assert.equal(offer.shippingDetails.deliveryTime.transitTime.maxValue, 1);
  });

  it("embeds shippingDetails on PDP and homepage Product offers", () => {
    const pdp = productJsonLd({
      locale: "en",
      name: "Pastel Rose Bouquet",
      description: "Pastel Rose Bouquet",
      image: "/bouquets/shown/w-01.jpg",
      price: 500000,
      url: "https://sistersflowers.vn/en/shop/x",
    });
    assert.ok(
      pdp.offers.shippingDetails?.shippingDestination?.addressCountry === "VN",
    );

    const home = homepageProductListJsonLd("vi", [
      {
        name: "Bó hoa",
        description: "Bó hoa",
        image: "/x.jpg",
        price: 400000,
        slug: "bouquet-x",
      },
    ]);
    const item = home.itemListElement[0]?.item;
    assert.equal(
      item?.offers?.shippingDetails?.shippingRate?.currency,
      "VND",
    );
  });
});

describe("product brand identifier", () => {
  it("uses Sisters Flowers brand — no fake GTIN for handmade bouquets", () => {
    assert.deepEqual(productBrandJsonLd(), {
      "@type": "Brand",
      name: BRAND.name,
    });
    const pdp = productJsonLd({
      locale: "vi",
      name: "Bó hoa hồng pastel",
      description: "Bó hoa hồng pastel",
      image: "/x.jpg",
      price: 450000,
      url: "https://sistersflowers.vn/vi/shop/x",
      sku: "SF-0018",
    });
    assert.equal(pdp.brand.name, "Sisters Flowers");
    assert.equal(pdp.sku, "SF-0018");
    assert.equal("gtin" in pdp, false);

    const home = homepageProductListJsonLd("en", [
      {
        name: "Pastel Rose Bouquet",
        description: "Pastel Rose Bouquet",
        image: "/x.jpg",
        price: 400000,
        slug: "bouquet-x",
      },
    ]);
    assert.equal(home.itemListElement[0]?.item?.brand?.name, BRAND.name);
  });
});

describe("aggregateRating only with real votes", () => {
  it("omits aggregateRating when there are no guest ratings", () => {
    const home = homepageProductListJsonLd("vi", [
      {
        name: "Bó hoa",
        description: "Bó hoa",
        image: "/x.jpg",
        price: 400000,
        slug: "bouquet-x",
        ratingCount: 0,
        ratingAverage: null,
      },
    ]);
    assert.equal(
      "aggregateRating" in (home.itemListElement[0]?.item ?? {}),
      false,
    );
  });

  it("includes aggregateRating when real votes exist", () => {
    const home = homepageProductListJsonLd("en", [
      {
        name: "Pastel Rose Bouquet",
        description: "Pastel Rose Bouquet",
        image: "/x.jpg",
        price: 450000,
        slug: "bouquet-y",
        ratingCount: 4,
        ratingAverage: 4.8,
      },
    ]);
    assert.deepEqual(home.itemListElement[0]?.item?.aggregateRating, {
      "@type": "AggregateRating",
      ratingValue: 4.8,
      reviewCount: 4,
      bestRating: 5,
      worstRating: 1,
    });
  });
});

describe("fresh flower return policy", () => {
  it("marks returns not permitted for perishable bouquets", () => {
    const policy = freshFlowerReturnPolicyJsonLd("en");
    assert.equal(policy["@type"], "MerchantReturnPolicy");
    assert.equal(policy.applicableCountry, "VN");
    assert.equal(
      policy.returnPolicyCategory,
      "https://schema.org/MerchantReturnNotPermitted",
    );
    assert.match(policy.merchantReturnLink, /\/en\/return-policy$/);

    const offer = productOfferJsonLd(
      450000,
      "https://sistersflowers.vn/zh/shop/x",
      "zh",
    );
    assert.equal(
      offer.hasMerchantReturnPolicy.returnPolicyCategory,
      "https://schema.org/MerchantReturnNotPermitted",
    );
    assert.match(
      offer.hasMerchantReturnPolicy.merchantReturnLink,
      /\/zh\/return-policy$/,
    );
  });
});

describe("locale hreflang URLs", () => {
  it("keeps homepage alternates on the canonical URL without a trailing slash", () => {
    const languages = localeAlternates("").languages;
    assert.equal(languages.vi, "https://sistersflowers.vn/vi");
    assert.equal(languages.en, "https://sistersflowers.vn/en");
    assert.equal(languages["x-default"], "https://sistersflowers.vn/vi");
    assert.equal(languages.vi.endsWith("/"), false);
  });

  it("keeps inner page alternates unchanged", () => {
    const languages = localeAlternates("/shop").languages;
    assert.equal(languages.vi, "https://sistersflowers.vn/vi/shop");
  });
});

describe("organization contact", () => {
  it("publishes the TNHH HQ phone and keeps Da Lat studio 329", () => {
    const data = organizationJsonLd("vi");
    const org = data["@graph"][0] as {
      legalName?: string;
      taxID?: string;
      areaServed: Array<{ name: string }>;
      contactPoint: Array<{ telephone: string; availableLanguage?: string[] }>;
    };
    assert.equal(org.legalName, "CÔNG TY TNHH SISTERS FLOWERS");
    assert.equal(org.taxID, "0402369164");
    assert.equal(org.contactPoint[0]?.telephone, "+84-327-453-536");
    assert.deepEqual(
      org.areaServed.map((city) => city.name),
      ["Da Lat", "Da Nang"],
    );
    const dalat = data["@graph"].find(
      (node) => (node as { "@id"?: string })["@id"] === BRAND_ENTITY_IDS.dalat,
    ) as {
      telephone: string[];
      address: { streetAddress: string };
      sameAs: string[];
      parentOrganization: { "@id": string };
    };
    assert.equal(dalat.telephone[0], "+84904985761");
    assert.ok(dalat.telephone.includes("+84964889329"));
    assert.match(dalat.address.streetAddress, /Thi Sách|Thi Sach/);
    assert.equal(dalat.parentOrganization["@id"], BRAND_ENTITY_IDS.organization);
    assert.ok(dalat.sameAs.includes("https://wa.me/84904985761"));
    assert.equal(
      dalat.sameAs.includes("https://wa.me/84327453536"),
      false,
    );
    const danang = data["@graph"].find(
      (node) => (node as { "@id"?: string })["@id"] === BRAND_ENTITY_IDS.danang,
    ) as { name: string; alternateName: string };
    assert.equal(danang.name, "Sisters Flowers Da Nang");
    assert.equal(danang.alternateName, "Sisters Flowers Shop");
    assert.equal(org.contactPoint[0]?.availableLanguage, undefined);
  });

  it("keeps contact page entities on the same stable studio ids", () => {
    const data = contactPageJsonLd("en", {
      name: "Contact Sisters Flowers",
      description: "Studio contacts",
    });
    const page = data["@graph"].find(
      (node) => (node as { "@type"?: string })["@type"] === "ContactPage",
    ) as {
      url: string;
      mainEntity: Array<{ "@id": string }>;
      about: { "@id": string };
    };
    assert.equal(page.url, "https://sistersflowers.vn/en/contact");
    assert.equal(page.about["@id"], BRAND_ENTITY_IDS.organization);
    assert.deepEqual(
      page.mainEntity.map((item) => item["@id"]),
      [BRAND_ENTITY_IDS.danang, BRAND_ENTITY_IDS.dalat],
    );
    const floristIds = data["@graph"]
      .filter((node) => (node as { "@type"?: string })["@type"] === "Florist")
      .map((node) => (node as { "@id": string })["@id"]);
    assert.deepEqual(floristIds, [
      BRAND_ENTITY_IDS.danang,
      BRAND_ENTITY_IDS.dalat,
    ]);
  });
});
