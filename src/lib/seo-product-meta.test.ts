import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildProductMetaDescription,
  homepageProductListJsonLd,
  productJsonLd,
  productOfferJsonLd,
} from "@/lib/seo";
import { defaultDeliveryConfig } from "@/lib/delivery";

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

describe("productOfferJsonLd shippingDetails", () => {
  it("includes VN OfferShippingDetails for GSC merchant listing", () => {
    const offer = productOfferJsonLd(
      450000,
      "https://sistersflowers.vn/vi/shop/bouquet-img-0018",
    );
    assert.equal(offer.shippingDetails["@type"], "OfferShippingDetails");
    assert.equal(offer.shippingDetails.shippingDestination.addressCountry, "VN");
    assert.equal(offer.shippingDetails.shippingRate.currency, "VND");
    assert.equal(
      offer.shippingDetails.shippingRate.value,
      defaultDeliveryConfig.baseFee,
    );
    assert.equal(
      offer.shippingDetails.shippingRate.maxValue,
      defaultDeliveryConfig.midFee,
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
