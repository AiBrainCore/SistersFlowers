import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_DELIVERY_ENGINE_SETTINGS } from "@/lib/delivery-engine/pricing";
import { signDeliveryQuote } from "@/lib/delivery-engine/quote";
import {
  repriceSavedStudioDistance,
  resolveStudioDeliveryQuote,
} from "@/lib/studio-delivery";

process.env.ADMIN_SECRET ||= "studio-delivery-test-secret";

function token(overrides: Partial<Parameters<typeof signDeliveryQuote>[0]> = {}) {
  return signDeliveryQuote({
    citySlug: "dalat",
    address: "27T Thi Sách, Phường 6, Đà Lạt",
    lat: 11.94,
    lng: 108.44,
    distanceMeters: 3200,
    feeVnd: 1,
    subtotalVnd: 450000,
    pricingVersion: 1,
    vehicle: "motorcycle",
    exp: Date.now() + 60_000,
    ...overrides,
  });
}

describe("resolveStudioDeliveryQuote", () => {
  it("uses the signed distance and ignores a client-typed fee", () => {
    const resolved = resolveStudioDeliveryQuote({
      token: token(),
      citySlug: "dalat",
      subtotalVnd: 450000,
      settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
    });
    assert.equal(resolved.ok, true);
    if (!resolved.ok) return;
    assert.equal(resolved.snapshot.feeVnd, 30000);
    assert.equal(resolved.snapshot.distanceMeters, 3200);
    assert.equal(resolved.snapshot.address.includes("Thi Sách"), true);
  });

  it("adds the extra kilometre fee beyond 5 km", () => {
    const resolved = resolveStudioDeliveryQuote({
      token: token({ distanceMeters: 7000 }),
      citySlug: "dalat",
      subtotalVnd: 450000,
      settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
    });
    assert.equal(resolved.ok, true);
    if (!resolved.ok) return;
    assert.equal(resolved.snapshot.feeVnd, 42000);
  });

  it("makes delivery free within 5 km from 1,000,000 VND", () => {
    const resolved = resolveStudioDeliveryQuote({
      token: token({ distanceMeters: 4000 }),
      citySlug: "dalat",
      subtotalVnd: 1_000_000,
      settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
    });
    assert.equal(resolved.ok, true);
    if (!resolved.ok) return;
    assert.equal(resolved.snapshot.feeVnd, 0);
  });

  it("rejects a quote for the other city", () => {
    const resolved = resolveStudioDeliveryQuote({
      token: token({ citySlug: "danang" }),
      citySlug: "dalat",
      subtotalVnd: 450000,
      settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
    });
    assert.deepEqual(resolved, { ok: false, reason: "quote_required" });
  });

  it("rejects a missing or expired token", () => {
    assert.deepEqual(
      resolveStudioDeliveryQuote({
        token: "",
        citySlug: "dalat",
        subtotalVnd: 450000,
        settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
      }),
      { ok: false, reason: "quote_required" },
    );
    assert.deepEqual(
      resolveStudioDeliveryQuote({
        token: token({ exp: Date.now() - 1000 }),
        citySlug: "dalat",
        subtotalVnd: 450000,
        settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
      }),
      { ok: false, reason: "quote_required" },
    );
  });
});

describe("repriceSavedStudioDistance", () => {
  it("recalculates the fee when the order total changes", () => {
    const repriced = repriceSavedStudioDistance({
      distanceMeters: 4000,
      subtotalVnd: 1_000_000,
      settings: DEFAULT_DELIVERY_ENGINE_SETTINGS,
    });
    assert.equal(repriced.ok, true);
    if (!repriced.ok) return;
    assert.equal(repriced.feeVnd, 0);
  });
});
