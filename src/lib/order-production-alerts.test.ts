import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateOrderProductionAlert } from "./order-production-alerts";

describe("production alerts", () => {
  it("flags an early next-day delivery only near the delivery time", () => {
    // Saigon 18 Dec 2026 06:00 → one hour before 07:00 delivery
    const now = new Date("2026-12-17T23:00:00.000Z");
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
    assert.doesNotMatch(alert?.messageEn || "", /overdue/);
  });

  it("uses delivery time thresholds for studio and web orders", () => {
    const cases: [string, string | null][] = [
      ["2026-12-27T08:38:00+07:00", null],
      ["2026-12-27T10:59:00+07:00", null],
      ["2026-12-27T11:00:00+07:00", "reminder"],
      ["2026-12-27T12:59:00+07:00", "reminder"],
      ["2026-12-27T13:00:00+07:00", "urgent"],
      ["2026-12-27T13:59:00+07:00", "urgent"],
      ["2026-12-27T14:00:00+07:00", "critical"],
      ["2026-12-27T15:00:00+07:00", "critical"],
      ["2026-12-27T20:30:00+07:00", "critical"],
    ];
    for (const source of ["studio", "shop"]) {
      for (const status of source === "studio" ? ["new", "making"] : ["confirmed", "preparing"]) {
        for (const [time, expected] of cases) {
          const alert = evaluateOrderProductionAlert(
            {
              id: "o-time",
              reference: "R-TIME",
              status,
              source,
              fulfillment: "delivery",
              acknowledgedAt: new Date("2026-12-27T00:00:00Z"),
              productionDate: "2026-12-27",
              deliveryDate: "2026-12-27",
              deliveryTime: "15:00",
            },
            new Date(time),
          );
          assert.equal(alert?.severity ?? null, expected, `${source}/${status} at ${time}`);
        }
      }
    }
  });

  it("does not escalate evening orders at a fixed end of the workday", () => {
    const order = {
      id: "o-evening",
      reference: "R-EVENING",
      status: "making",
      source: "studio",
      fulfillment: "pickup",
      acknowledgedAt: new Date("2026-12-27T00:00:00Z"),
      productionDate: "2026-12-27",
      deliveryDate: "2026-12-27",
      deliveryTime: "23:00",
    };
    assert.equal(
      evaluateOrderProductionAlert(order, new Date("2026-12-27T18:30:00+07:00")),
      null,
    );
    assert.equal(
      evaluateOrderProductionAlert(order, new Date("2026-12-27T20:00:00+07:00"))?.severity,
      "reminder",
    );
    const overdue = evaluateOrderProductionAlert(
      order,
      new Date("2026-12-27T23:01:00+07:00"),
    );
    assert.equal(overdue?.severity, "critical");
    assert.match(overdue?.messageVi || "", /chưa xác nhận/);
  });

  it("keeps delivery alert thresholds for ready orders", () => {
    const order = {
      id: "o-ready",
      reference: "R-READY",
      status: "ready",
      source: "studio",
      fulfillment: "delivery",
      deliveryDate: "2026-12-27",
      deliveryTime: "15:00",
    };
    for (const [time, expected] of [
      ["11:30", null],
      ["12:00", "reminder"],
      ["13:30", "urgent"],
      ["15:00", "critical"],
    ] as const) {
      const alert = evaluateOrderProductionAlert(
        order,
        new Date(`2026-12-27T${time}:00+07:00`),
      );
      assert.equal(alert?.severity ?? null, expected);
    }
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
