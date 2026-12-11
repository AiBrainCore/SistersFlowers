import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  deliveryFeeMismatch,
  feeFromKm,
} from "@/lib/checkout-delivery";
import { defaultDeliveryConfig } from "@/lib/delivery";

describe("feeFromKm", () => {
  it("returns base fee inside included km", () => {
    assert.equal(feeFromKm(3, defaultDeliveryConfig), defaultDeliveryConfig.baseFee);
  });

  it("returns null when quoteOnly", () => {
    assert.equal(feeFromKm(3, defaultDeliveryConfig, true), null);
  });

  it("returns null beyond max km", () => {
    assert.equal(feeFromKm(99, defaultDeliveryConfig), null);
  });
});

describe("deliveryFeeMismatch", () => {
  it("flags underpaid client fee against fixed server fee", () => {
    assert.equal(
      deliveryFeeMismatch(1, { fee: 30000, quoteOnly: false, km: 3 }),
      true,
    );
  });

  it("accepts matching rounded fees", () => {
    assert.equal(
      deliveryFeeMismatch(30000, { fee: 30000, quoteOnly: false, km: 3 }),
      false,
    );
  });

  it("flags fixed client fee when server requires quote", () => {
    assert.equal(
      deliveryFeeMismatch(30000, { fee: null, quoteOnly: true, km: 99 }),
      true,
    );
  });

  it("allows null client fee on quote path", () => {
    assert.equal(
      deliveryFeeMismatch(null, { fee: null, quoteOnly: true, km: 99 }),
      false,
    );
  });
});
