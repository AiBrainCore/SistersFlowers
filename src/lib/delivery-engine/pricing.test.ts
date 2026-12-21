import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_DELIVERY_ENGINE_SETTINGS,
  priceDelivery,
  validateDeliveryPricingSettings,
} from "./pricing";

const settings = DEFAULT_DELIVERY_ENGINE_SETTINGS;

function fee(distanceMeters: number, subtotalVnd: number, mode = settings) {
  return priceDelivery({
    distanceMeters,
    subtotalVnd,
    fulfillment: "delivery",
    settings: mode,
  }).feeVnd;
}

describe("delivery engine pricing", () => {
  it("charges the base fee inside 5 km below the free threshold", () => {
    assert.equal(fee(2000, 850_000), 30_000);
    assert.equal(fee(4999, 999_999), 30_000);
    assert.equal(fee(5000, 850_000), 30_000);
  });

  it("makes the base distance free from 1,000,000 in FREE_BASE_DISTANCE", () => {
    assert.equal(fee(2000, 1_000_000), 0);
    assert.equal(fee(5000, 1_000_001), 0);
    assert.equal(fee(6000, 1_000_000), 5_000);
    assert.equal(fee(8000, 1_000_000), 15_000);
    assert.equal(fee(10000, 850_000), 55_000);
    assert.equal(fee(15000, 1_000_000), 50_000);
    assert.equal(fee(20000, 850_000), 105_000);
    assert.equal(fee(50000, 1_000_000), 225_000);
  });

  it("prices a partial extra kilometre from metres", () => {
    assert.equal(fee(5001, 850_000), 30_000);
    assert.equal(fee(5500, 850_000), 33_000);
  });

  it("keeps the normal fee beyond the radius in FREE_WITHIN_RADIUS", () => {
    const radius = {
      ...settings,
      freeDeliveryMode: "FREE_WITHIN_RADIUS" as const,
    };
    assert.equal(fee(4000, 1_000_000, radius), 0);
    assert.equal(fee(6000, 1_000_000, radius), 35_000);
  });

  it("returns zero for pickup and refuses invalid or capped distances", () => {
    assert.equal(
      priceDelivery({
        distanceMeters: 9000,
        subtotalVnd: 100_000,
        fulfillment: "pickup",
        settings,
      }).feeVnd,
      0,
    );
    assert.equal(
      priceDelivery({
        distanceMeters: -1,
        subtotalVnd: 100_000,
        fulfillment: "delivery",
        settings,
      }).ok,
      false,
    );
    assert.equal(
      priceDelivery({
        distanceMeters: 12_000,
        subtotalVnd: 100_000,
        fulfillment: "delivery",
        settings: { ...settings, maxDistanceMeters: 10_000 },
      }).reason,
      "beyond_max",
    );
  });

  it("rejects negative admin values", () => {
    assert.deepEqual(
      validateDeliveryPricingSettings({ ...settings, baseFeeVnd: -1 }),
      ["baseFeeVnd"],
    );
  });
});
