import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildIvoryHandoffPushPayload,
  buildPushPayload,
  canEnableStaffPush,
  staffShouldReceiveIvoryHandoffPush,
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

  it("pushes an Ivory handoff to the city manager and owners, not florists", () => {
    assert.equal(
      staffShouldReceiveIvoryHandoffPush(
        { role: "manager", cityScope: "dalat", active: true },
        "dalat",
      ),
      true,
    );
    assert.equal(
      staffShouldReceiveIvoryHandoffPush(
        { role: "manager", cityScope: "danang", active: true },
        "dalat",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveIvoryHandoffPush(
        { role: "florist", cityScope: "dalat", active: true },
        "dalat",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveIvoryHandoffPush(
        { role: "owner", cityScope: "danang", active: true },
        "dalat",
      ),
      true,
    );
    const payload = buildIvoryHandoffPushPayload(
      { conversationId: "chat1", citySlug: "dalat", channel: "web" },
      "en",
    );
    assert.equal(payload.url, "/admin/ivory/chat1");
    assert.match(payload.body, /Da Lat|Đà Lạt/);
  });

  it("builds body with code, total, and delivery when", () => {
    const payload = buildPushPayload(
      {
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
      },
      "en",
    );
    assert.match(payload.title, /New order/);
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

  it("builds Vietnamese new-order title by default", () => {
    const payload = buildPushPayload({
      orderId: "ord_2",
      reference: "R",
      saleCode: "DN-1",
      customerName: "A",
      source: "studio",
    });
    assert.match(payload.title, /Đơn mới/);
  });
});

describe("studio payment resolve", () => {
  it("marks deposit when amount is below total", async () => {
    const { resolveStudioPayment } = await import("./studio-orders");
    const r = resolveStudioPayment({
      deliveryTotal: 1_000_000,
      amountReceivedNow: 100_000,
    });
    assert.equal(r.ok, true);
    assert.equal(r.paymentStatus, "deposit");
    assert.equal(r.depositAmount, 100_000);
    assert.equal(r.remain, 900_000);
  });

  it("marks paid when collected reaches total", async () => {
    const { resolveStudioPayment } = await import("./studio-orders");
    const r = resolveStudioPayment({
      deliveryTotal: 1_000_000,
      amountReceivedNow: 900_000,
      previousDeposit: 100_000,
    });
    assert.equal(r.ok, true);
    assert.equal(r.paymentStatus, "paid");
    assert.equal(r.remain, 0);
  });
});

describe("studio create payment commitment", () => {
  it("allows deposit with amount, paid, and trusted COD", async () => {
    const { validateStudioCreatePayment } = await import("./studio-orders");
    assert.equal(
      validateStudioCreatePayment({
        paymentStatus: "deposit",
        depositAmount: 300_000,
        deliveryTotal: 1_600_000,
      }).ok,
      true,
    );
    assert.equal(
      validateStudioCreatePayment({
        paymentStatus: "paid",
        depositAmount: 0,
        deliveryTotal: 1_600_000,
      }).ok,
      true,
    );
    assert.equal(
      validateStudioCreatePayment({
        paymentStatus: "cod",
        depositAmount: 0,
        deliveryTotal: 1_600_000,
      }).ok,
      true,
    );
  });

  it("allows a required deposit before the money arrives", async () => {
    const { validateStudioCreatePayment } = await import("./studio-orders");
    const waiting = validateStudioCreatePayment({
      paymentStatus: "unpaid",
      depositAmount: 0,
      depositRequired: 200_000,
      deliveryTotal: 500_000,
    });
    assert.equal(waiting.ok, true);
  });

  it("rejects a zero deposit unless a manager allows it", async () => {
    const { validateStudioCreatePayment } = await import("./studio-orders");
    const blocked = validateStudioCreatePayment({
      paymentStatus: "unpaid",
      depositAmount: 0,
      depositRequired: 0,
      deliveryTotal: 500_000,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, "deposit_permission");

    const allowed = validateStudioCreatePayment({
      paymentStatus: "unpaid",
      depositAmount: 0,
      depositRequired: 0,
      deliveryTotal: 500_000,
      allowNoDeposit: true,
    });
    assert.equal(allowed.ok, true);
  });
});
