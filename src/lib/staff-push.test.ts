import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPushPayload,
  canEnableStaffPush,
  staffShouldReceiveOrderPush,
} from "./staff-push";

describe("staff push recipients", () => {
  it("notifies every active owner", () => {
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "owner", cityScope: "both", active: true },
        "dalat",
      ),
      true,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "owner", cityScope: "danang", active: true },
        "dalat",
      ),
      true,
    );
  });

  it("notifies city florists, managers, and both-scope staff", () => {
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "florist", cityScope: "dalat", active: true },
        "dalat",
      ),
      true,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "manager", cityScope: "dalat", active: true },
        "dalat",
      ),
      true,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "florist", cityScope: "danang", active: true },
        "dalat",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "florist", cityScope: "both", active: true },
        "danang",
      ),
      true,
    );
  });

  it("skips viewers and inactive staff", () => {
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "viewer", cityScope: "both", active: true },
        "danang",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "owner", cityScope: "both", active: false },
        "danang",
      ),
      false,
    );
  });

  it("owners, managers, and florists can enable device alerts", () => {
    assert.equal(canEnableStaffPush("owner"), true);
    assert.equal(canEnableStaffPush("manager"), true);
    assert.equal(canEnableStaffPush("florist"), true);
    assert.equal(canEnableStaffPush("viewer"), false);
  });

  it("builds body with code, total, and delivery when", () => {
    const payload = buildPushPayload({
      orderId: "ord_1",
      reference: "SF-REF",
      saleCode: "DL-261208-003",
      customerName: "Smoke test",
      citySlug: "dalat",
      source: "shop",
      fulfillment: "pickup",
      total: 1000,
      deliveryDate: "2026-12-09",
      deliveryTime: "11:00",
    });
    assert.match(payload.title, /DL-261208-003/);
    assert.match(payload.body, /Smoke test/);
    assert.match(payload.body, /1\.000₫|1000₫/);
    assert.match(payload.body, /2026-12-09/);
    assert.match(payload.body, /11:00/);
    assert.match(payload.body, /Pickup/);
    assert.equal(payload.url, "/admin/orders/ord_1");
  });

  it("routes test payloads to the orders list", () => {
    const payload = buildPushPayload({
      orderId: "test",
      reference: "TEST-PUSH",
      saleCode: "TEST-PUSH",
      customerName: "Staff test",
      citySlug: "dalat",
      source: "studio",
    });
    assert.equal(payload.url, "/admin/orders");
    assert.equal(payload.tag, "order-test");
  });
});
