import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyFreeDeliveryFee,
  freeDeliveryRemaining,
  qualifiesForFreeDelivery,
} from "./free-delivery";

describe("Da Nang free delivery", () => {
  it("counts the remaining flower amount up to 2,000,000", () => {
    assert.equal(freeDeliveryRemaining(1_650_000), 350_000);
    assert.equal(freeDeliveryRemaining(2_000_000), 0);
    assert.equal(freeDeliveryRemaining(2_400_000), 0);
  });

  it("makes Hoa Cuong and Hai Chau free from 2,000,000", () => {
    assert.equal(
      qualifiesForFreeDelivery({
        citySlug: "danang",
        subtotal: 2_000_000,
        km: 2,
      }),
      true,
    );
    assert.equal(
      applyFreeDeliveryFee(25_000, {
        citySlug: "danang",
        subtotal: 2_000_000,
        km: 3,
      }),
      0,
    );
  });

  it("keeps the page fee below the threshold, beyond 3 km, and in Da Lat", () => {
    assert.equal(
      applyFreeDeliveryFee(25_000, {
        citySlug: "danang",
        subtotal: 1_999_999,
        km: 3,
      }),
      25_000,
    );
    assert.equal(
      applyFreeDeliveryFee(30_556, {
        citySlug: "danang",
        subtotal: 2_500_000,
        km: 8,
      }),
      30_556,
    );
    assert.equal(
      applyFreeDeliveryFee(30_000, {
        citySlug: "dalat",
        subtotal: 2_500_000,
        km: 3,
      }),
      30_000,
    );
  });

  it("does not turn a quote or pickup into the free-delivery rule", () => {
    assert.equal(
      qualifiesForFreeDelivery({
        citySlug: "danang",
        subtotal: 2_500_000,
        km: 3,
        quoteOnly: true,
      }),
      false,
    );
    assert.equal(
      qualifiesForFreeDelivery({
        citySlug: "danang",
        subtotal: 2_500_000,
        km: 2,
        fulfillment: "pickup",
      }),
      false,
    );
  });
});
