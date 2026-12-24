import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateOrderProductionAlert } from "./order-production-alerts";

describe("production alerts", () => {
  it("flags WAITING order on production day with early delivery as urgent/critical", () => {
    // Saigon 17 Dec 2026 21:25 → production day overdue past 20:00 end
    const now = new Date("2026-12-17T14:25:00.000Z"); // 21:25 +07
    const alert = evaluateOrderProductionAlert(
      {
        id: "o1",
        reference: "R1",
        saleCode: "DL-261217-003",
        status: "new",
        source: "studio",
        fulfillment: "delivery",
        acknowledgedAt: new Date("2026-12-17T04:00:00Z"),
        productionDate: "2026-12-17",
        deliveryDate: "2026-12-18",
        deliveryTime: "07:00",
        items: [{ name: "Kệ hoa chúc mừng", qty: 2 }],
      },
      now,
    );
    assert.ok(alert);
    assert.equal(alert?.kind, "production");
    assert.equal(alert?.severity, "critical");
    assert.match(alert?.messageVi || "", /chưa xác nhận/);
  });

  it("clears production alert when Ready", () => {
    const now = new Date("2026-12-17T14:25:00.000Z");
    const alert = evaluateOrderProductionAlert(
      {
        id: "o1",
        reference: "R1",
        saleCode: "DL-261217-003",
        status: "ready",
        source: "studio",
        fulfillment: "delivery",
        acknowledgedAt: new Date(),
        productionDate: "2026-12-17",
        deliveryDate: "2026-12-18",
        deliveryTime: "07:00",
        items: [{ name: "Kệ", qty: 1 }],
      },
      now,
    );
    // Ready → delivery reminder only if within deliveryReminderHours (3h).
    // 07:00 next day is ~9.5h away → no alert
    assert.equal(alert, null);
  });

  it("does not alert unpaid New (unacknowledged) web orders", () => {
    const now = new Date("2026-12-17T14:25:00.000Z");
    const alert = evaluateOrderProductionAlert(
      {
        id: "o2",
        reference: "WEB-1",
        status: "new",
        source: "shop",
        fulfillment: "delivery",
        acknowledgedAt: null,
        productionDate: "2026-12-17",
        deliveryDate: "2026-12-18",
        deliveryTime: "07:00",
      },
      now,
    );
    assert.equal(alert, null);
  });

  it("warns a manager when a studio deposit is still unpaid near delivery", () => {
    const now = new Date("2026-12-17T14:25:00.000Z");
    const alert = evaluateOrderProductionAlert(
      {
        id: "o3",
        reference: "SF-DEP",
        saleCode: "DN-261217-009",
        status: "new",
        source: "studio",
        fulfillment: "delivery",
        acknowledgedAt: null,
        paymentStatus: "unpaid",
        depositRequired: 200_000,
        depositAmount: 0,
        productionDate: "2026-12-17",
        deliveryDate: "2026-12-17",
        deliveryTime: "18:00",
      },
      now,
    );
    assert.ok(alert);
    assert.equal(alert?.kind, "deposit");
  });
});
