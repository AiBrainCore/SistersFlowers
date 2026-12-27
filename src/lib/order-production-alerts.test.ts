import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateOrderProductionAlert } from "./order-production-alerts";

describe("production alerts", () => {
  it("flags an early next-day delivery as critical before handover", () => {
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

  it("counts only working hours across the closed overnight period", () => {
    const cases: {
      deliveryTime: string;
      reminder: string;
      urgent: string;
      critical: string;
    }[] = [
      { deliveryTime: "06:30", reminder: "2026-12-31T16:30", urgent: "2026-12-31T18:30", critical: "2026-12-31T19:30" },
      { deliveryTime: "07:00", reminder: "2026-12-31T16:30", urgent: "2026-12-31T18:30", critical: "2026-12-31T19:30" },
      { deliveryTime: "08:00", reminder: "2026-12-31T17:30", urgent: "2026-12-31T19:30", critical: "2027-01-01T07:00" },
      { deliveryTime: "09:30-10:00", reminder: "2026-12-31T19:00", urgent: "2027-01-01T07:30", critical: "2027-01-01T08:30" },
      { deliveryTime: "10:30", reminder: "2026-12-31T20:00", urgent: "2027-01-01T08:30", critical: "2027-01-01T09:30" },
      { deliveryTime: "11:00", reminder: "2027-01-01T07:00", urgent: "2027-01-01T09:00", critical: "2027-01-01T10:00" },
      { deliveryTime: "15:00", reminder: "2027-01-01T11:00", urgent: "2027-01-01T13:00", critical: "2027-01-01T14:00" },
      { deliveryTime: "20:30", reminder: "2027-01-01T16:30", urgent: "2027-01-01T18:30", critical: "2027-01-01T19:30" },
      { deliveryTime: "23:00", reminder: "2027-01-01T16:30", urgent: "2027-01-01T18:30", critical: "2027-01-01T19:30" },
    ];
    const ms = (time: string) => new Date(`${time}:00+07:00`).getTime();
    for (const c of cases) {
      for (const fulfillment of ["delivery", "pickup"]) {
        const order = {
          id: "o-working",
          reference: "R-WORKING",
          status: "making",
          source: "studio",
          fulfillment,
          productionDate: "2026-12-31",
          deliveryDate: "2027-01-01",
          deliveryTime: c.deliveryTime,
        };
        const check = (time: number, severity: string | null) => {
          const alert = evaluateOrderProductionAlert(order, new Date(time));
          assert.equal(
            alert?.severity ?? null,
            severity,
            `${fulfillment} ${c.deliveryTime} at ${new Date(time).toISOString()}`,
          );
          return alert;
        };
        check(ms(c.reminder) - 1, null);
        const thresholds = [
          [c.reminder, "reminder", null],
          [c.urgent, "urgent", "reminder"],
          [c.critical, "critical", "urgent"],
        ] as const;
        for (const [time, severity, previous] of thresholds) {
          check(ms(time) - 1, previous);
          const alert = check(ms(time), severity);
          assert.equal(alert?.dueAt, ms(time));
          assert.doesNotMatch(alert?.messageEn || "", /overdue/);
        }
        const deadline = ms(`2027-01-01T${c.deliveryTime.slice(0, 5)}`);
        const before = check(deadline - 1, "critical");
        assert.equal(before?.deliveryDueAt, deadline);
        assert.doesNotMatch(before?.messageEn || "", /overdue/);
        const overdue = check(deadline, "critical");
        assert.match(overdue?.messageEn || "", /overdue/);
        assert.equal(evaluateOrderProductionAlert({ ...order, status: "cancelled" }, new Date(deadline)), null);
      }
    }
  });

  it("keeps the same severity while the studio is closed overnight", () => {
    const order = {
      id: "o-night",
      reference: "R-NIGHT",
      status: "making",
      source: "studio",
      fulfillment: "delivery",
      deliveryDate: "2026-12-28",
      deliveryTime: "08:00",
    };
    for (const time of ["2026-12-27T20:30", "2026-12-27T23:59", "2026-12-28T00:00", "2026-12-28T06:59"]) {
      assert.equal(
        evaluateOrderProductionAlert(order, new Date(`${time}:00+07:00`))?.severity,
        "urgent",
      );
    }
    assert.equal(
      evaluateOrderProductionAlert(order, new Date("2026-12-28T07:00:00+07:00"))?.severity,
      "critical",
    );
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
