import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chartCeiling,
  dashboardOrderBatches,
  dashboardPaymentsReceived,
  orderProductValue,
  resolveDashCity,
  resolveDashRange,
} from "./admin-dashboard-stats";

describe("dashboard order paging", () => {
  it("reads beyond the former 5,000-order cap without skipping tied timestamps", async () => {
    const orders = Array.from({ length: 5101 }, (_, index) => ({
      id: String(index).padStart(6, "0"),
      createdAt: new Date("2027-01-01T00:00:00Z"),
    }));
    const visited: string[] = [];
    for await (const batch of dashboardOrderBatches(
      async (cursor) => {
        const start = cursor
          ? orders.findIndex((o) => o.id === cursor.id && o.createdAt.getTime() === cursor.createdAt.getTime()) + 1
          : 0;
        return orders.slice(start, start + 500);
      },
      500,
    )) {
      visited.push(...batch.map((o) => o.id));
    }
    assert.deepEqual(visited, orders.map((o) => o.id));
  });
});

describe("dashboard filters", () => {
  it("keeps delivery fees out of product value and average", () => {
    assert.equal(orderProductValue(480000, 30000), 450000);
    assert.equal(orderProductValue(450000, 0), 450000);
    assert.equal(orderProductValue(450000, null), 450000);
  });

  it("rounds chart ceilings to readable steps", () => {
    assert.equal(chartCeiling(7), 10);
    assert.equal(chartCeiling(10), 10);
    assert.equal(chartCeiling(631622), 1000000);
  });

  it("locks city to staff scope for single-city florists", () => {
    assert.equal(resolveDashCity("dalat", "danang"), "danang");
    assert.equal(resolveDashCity("all", "dalat"), "dalat");
    assert.equal(resolveDashCity("dalat", "both"), "dalat");
    assert.equal(resolveDashCity("all", "both"), "all");
  });

  it("resolves week range to seven Saigon days", () => {
    const r = resolveDashRange({ range: "week" });
    assert.equal(r.range, "week");
    assert.ok(r.fromYmd <= r.toYmd);
    const ms = r.to.getTime() - r.from.getTime();
    assert.ok(ms >= 6 * 24 * 60 * 60 * 1000);
    assert.ok(ms < 8 * 24 * 60 * 60 * 1000);
  });

  it("resolves month range to rolling 30 Saigon days", () => {
    const r = resolveDashRange({ range: "month" });
    assert.equal(r.range, "month");
    assert.ok(r.fromYmd <= r.toYmd);
    const ms = r.to.getTime() - r.from.getTime();
    assert.ok(ms >= 29 * 24 * 60 * 60 * 1000);
    assert.ok(ms < 31 * 24 * 60 * 60 * 1000);
  });

  it("swaps inverted custom dates", () => {
    const r = resolveDashRange({
      range: "custom",
      from: "2026-12-10",
      to: "2026-12-01",
    });
    assert.equal(r.fromYmd, "2026-12-01");
    assert.equal(r.toYmd, "2026-12-10");
  });
});

describe("dashboard received payments", () => {
  const initial = {
    amount: 350000,
    kind: "cod",
    status: "confirmed",
    note: "Recorded at create",
    createdAt: new Date("2026-12-18T04:50:43Z"),
  };
  const confirmation = {
    amount: 350000,
    kind: "full",
    status: "confirmed",
    note: "Marked paid by admin",
    createdAt: new Date("2026-12-20T06:30:48Z"),
  };

  it("counts a historical COD order and its later confirmation once", () => {
    const payments = [initial, confirmation];
    const before = structuredClone(payments);
    assert.equal(dashboardPaymentsReceived(payments), 350000);
    assert.equal(dashboardPaymentsReceived([confirmation, initial]), 350000);
    assert.equal(
      dashboardPaymentsReceived([
        { ...initial, note: "Trusted COD recorded at create" },
        confirmation,
      ]),
      350000,
    );
    assert.deepEqual(payments, before);
  });

  it("preserves other COD orders and separate payments", () => {
    assert.equal(dashboardPaymentsReceived([]), 0);
    assert.equal(dashboardPaymentsReceived([initial]), 350000);
    assert.equal(dashboardPaymentsReceived([confirmation, { ...confirmation }]), 700000);
    assert.equal(
      dashboardPaymentsReceived([
        { ...initial, kind: "deposit", amount: 100000 },
        { ...confirmation, kind: "balance", amount: 250000 },
      ]),
      350000,
    );
    assert.equal(
      dashboardPaymentsReceived([initial, { ...confirmation, amount: 300000 }]),
      650000,
    );
    assert.equal(
      dashboardPaymentsReceived([
        initial,
        { ...confirmation, note: "Bank payment" },
      ]),
      700000,
    );
  });
});

describe("dashboard calendar ranges", () => {
  it("uses a full calendar month across different month lengths", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-27T05:00:00Z") });
    assert.equal(resolveDashRange({ range: "month" }).fromYmd, "2026-11-28");

    t.mock.timers.setTime(new Date("2027-03-01T05:00:00Z").getTime());
    assert.equal(resolveDashRange({ range: "month" }).fromYmd, "2027-02-02");

    t.mock.timers.setTime(new Date("2027-03-31T05:00:00Z").getTime());
    assert.equal(resolveDashRange({ range: "month" }).fromYmd, "2027-03-01");

    t.mock.timers.setTime(new Date("2028-02-29T05:00:00Z").getTime());
    assert.equal(resolveDashRange({ range: "month" }).fromYmd, "2028-01-30");

    const all = resolveDashRange({ range: "all" });
    assert.equal(all.range, "all");
    assert.equal(all.fromYmd, "1970-01-01");
    assert.equal(all.toYmd, "2028-02-29");
  });
});
