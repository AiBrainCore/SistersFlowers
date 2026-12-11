/**
 * Phase 7 — Complete Pricing acceptance locks (unit-level).
 * Manual storefront smoke still required after VPS deploy.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getNetworkListPrice,
  getNetworkSellPrice,
} from "@/lib/network-pricing";
import { deliveryFeeMismatch } from "@/lib/checkout-delivery";
import { applyPercentOff, pickPromotion } from "@/lib/promotions-core";
import { isOnSale } from "@/lib/product-sizes";

describe("Phase 7 pricing acceptance", () => {
  it("network sell ignores missing size on ladder products", () => {
    const product = {
      price: 600_000,
      productType: "bouquet",
      priceSm: 450_000,
      priceMd: 600_000,
      priceLg: 850_000,
    };
    assert.equal(getNetworkListPrice(product), 450_000);
    assert.equal(getNetworkSellPrice(product, "md"), 600_000);
    assert.equal(getNetworkSellPrice(product, null), null);
  });

  it("promotion % produces strikethrough was-price", () => {
    const { price, compareAt } = applyPercentOff(600_000, 10);
    assert.equal(compareAt, 600_000);
    assert.equal(price, 540_000);
    assert.ok(isOnSale(price, compareAt));
  });

  it("promotions do not stack — product scope beats network", () => {
    const winner = pickPromotion(
      [
        {
          id: "net",
          name: "net",
          percentOff: 50,
          startsAt: new Date(0),
          endsAt: new Date(8.64e15),
          cityId: null,
          categoryId: null,
          productIds: [],
        },
        {
          id: "prod",
          name: "prod",
          percentOff: 10,
          startsAt: new Date(0),
          endsAt: new Date(8.64e15),
          cityId: null,
          categoryId: null,
          productIds: ["p1"],
        },
      ],
      { productId: "p1", categoryIds: [], cityId: "c1" },
    );
    assert.equal(winner?.id, "prod");
  });

  it("delivery fee mismatch flags client underpay", () => {
    assert.equal(
      deliveryFeeMismatch(1, { fee: 30_000, quoteOnly: false, km: 3 }),
      true,
    );
    assert.equal(
      deliveryFeeMismatch(30_000, { fee: 30_000, quoteOnly: false, km: 3 }),
      false,
    );
  });
});
