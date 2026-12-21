import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyFreeDeliveryFee,
  freeDeliveryRemaining,
  qualifiesForFreeDelivery,
} from "./free-delivery";

describe("distance free delivery", () => {
  it("counts the remaining flower amount up to 1,000,000", () => {
    assert.equal(freeDeliveryRemaining(850_000), 150_000);
    assert.equal(freeDeliveryRemaining(1_000_000), 0);
    assert.equal(freeDeliveryRemaining(1_400_000), 0);
  });

  it("is free in both cities within 5 km from 1,000,000", () => {
    assert.equal(
      qualifiesForFreeDelivery({
        citySlug: "danang",
        subtotal: 1_000_000,
        km: 5,
      }),
      true,
    );
    assert.equal(
      applyFreeDeliveryFee(30_000, {
        citySlug: "dalat",
        subtotal: 1_200_000,
        km: 4,
      }),
      0,
    );
  });

  it("keeps the distance fee below the threshold and beyond 5 km", () => {
    assert.equal(
      applyFreeDeliveryFee(30_000, {
        citySlug: "danang",
        subtotal: 999_999,
        km: 3,
      }),
      30_000,
    );
    assert.equal(
      applyFreeDeliveryFee(36_000, {
        citySlug: "dalat",
        subtotal: 1_500_000,
        km: 6,
      }),
      36_000,
    );
  });

  it("does not turn a quote or pickup into the free-delivery rule", () => {
    assert.equal(
      qualifiesForFreeDelivery({
        citySlug: "danang",
        subtotal: 1_500_000,
        km: 3,
        quoteOnly: true,
      }),
      false,
    );
    assert.equal(
      qualifiesForFreeDelivery({
        citySlug: "dalat",
        subtotal: 1_500_000,
        km: 2,
        fulfillment: "pickup",
      }),
      false,
    );
  });
});
