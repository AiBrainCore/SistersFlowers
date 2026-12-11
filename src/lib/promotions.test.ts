import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyPercentOff,
  pickPromotion,
  promoteNetworkPrice,
  promotionMatches,
  promotionSpecificity,
  type ActivePromotion,
} from "@/lib/promotions-core";

function promo(
  partial: Partial<ActivePromotion> & Pick<ActivePromotion, "id" | "percentOff">,
): ActivePromotion {
  return {
    name: partial.name || partial.id,
    startsAt: new Date("2026-01-01T00:00:00+07:00"),
    endsAt: new Date("2026-12-31T23:59:59+07:00"),
    cityId: null,
    categoryId: null,
    productIds: [],
    ...partial,
  };
}

describe("applyPercentOff", () => {
  it("rounds VND and keeps was-price", () => {
    const { price, compareAt } = applyPercentOff(600_000, 10);
    assert.equal(compareAt, 600_000);
    assert.equal(price, 540_000);
  });

  it("steps down when rounding would hide the discount", () => {
    const { price, compareAt } = applyPercentOff(500_000, 1);
    assert.equal(compareAt, 500_000);
    assert.ok(price < compareAt);
  });
});

describe("pickPromotion", () => {
  const productId = "p1";
  const categoryId = "c1";
  const cityId = "city1";

  it("prefers product scope over category/city/network", () => {
    const winner = pickPromotion(
      [
        promo({ id: "net", percentOff: 50 }),
        promo({ id: "city", percentOff: 40, cityId }),
        promo({ id: "cat", percentOff: 30, categoryId }),
        promo({ id: "prod", percentOff: 10, productIds: [productId] }),
      ],
      { productId, categoryIds: [categoryId], cityId },
    );
    assert.equal(winner?.id, "prod");
  });

  it("among same specificity picks highest percent", () => {
    const winner = pickPromotion(
      [
        promo({ id: "a", percentOff: 10, cityId }),
        promo({ id: "b", percentOff: 25, cityId }),
      ],
      { productId, categoryIds: [], cityId },
    );
    assert.equal(winner?.id, "b");
  });

  it("skips city promo when city does not match", () => {
    assert.equal(
      promotionMatches(promo({ id: "x", percentOff: 20, cityId: "other" }), {
        productId,
        categoryIds: [],
        cityId,
      }),
      false,
    );
  });

  it("scores product > category > city", () => {
    assert.ok(
      promotionSpecificity(promo({ id: "p", percentOff: 1, productIds: ["p1"] })) >
        promotionSpecificity(
          promo({ id: "c", percentOff: 1, categoryId: "c1" }),
        ),
    );
  });
});

describe("promoteNetworkPrice", () => {
  it("returns compareAt only when discounted", () => {
    const out = promoteNetworkPrice(
      500_000,
      promo({ id: "x", percentOff: 20 }),
    );
    assert.equal(out.price, 400_000);
    assert.equal(out.compareAt, 500_000);
    assert.equal(out.promotionId, "x");
  });

  it("no promo leaves compareAt null", () => {
    const out = promoteNetworkPrice(500_000, null);
    assert.equal(out.price, 500_000);
    assert.equal(out.compareAt, null);
  });
});
