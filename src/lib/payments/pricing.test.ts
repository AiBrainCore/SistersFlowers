import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  paymentsReportToCsv,
  paymentsReportWhere,
  reportOrderBatches,
  reportPageNumber,
  summarizePaidRevenue,
} from "@/lib/payments/reporting";

describe("reporting", () => {
  it("keeps city and date bounds on both page and export filters", () => {
    const from = new Date("2026-12-01");
    const to = new Date("2026-12-31");
    assert.deepEqual(paymentsReportWhere({ citySlug: "danang", from, to }), {
      createdAt: { gte: from, lte: to },
      OR: [
        { branch: { is: { city: { slug: "danang" } } } },
        {
          AND: [
            { branchId: null },
            { OR: [{ zone: "danang" }, { zone: "pickup:danang" }, { zone: "studio:danang" }] },
          ],
        },
      ],
    });
    assert.deepEqual(paymentsReportWhere({ citySlug: null }), {});
    assert.deepEqual(paymentsReportWhere({ citySlug: "unknown-city" }), {
      branch: { city: { slug: "unknown-city" } },
    });
    assert.equal(reportPageNumber("-1"), 1);
    assert.equal(reportPageNumber("1.5"), 1);
    assert.equal(reportPageNumber("2"), 2);
  });

  it("exports every cursor batch beyond the former 2,000-row cap", async () => {
    const orders = Array.from({ length: 2101 }, (_, index) => ({
      id: String(2101 - index).padStart(6, "0"),
    }));
    const seen: string[] = [];
    for await (const batch of reportOrderBatches(
      async (cursor) => {
        const start = cursor ? orders.findIndex((o) => o.id === cursor) + 1 : 0;
        return orders.slice(start, start + 200);
      },
      200,
    )) {
      seen.push(...batch.map((o) => o.id));
    }
    assert.deepEqual(seen, orders.map((o) => o.id));
  });

  it("excludes unpaid from paid summary and exports csv", () => {
    const rows = [
      {
        reference: "A",
        source: "shop",
        city: "Da Lat",
        seller: "Hộ kinh doanh Sister Flower",
        branch: "Main",
        createdAt: "2026-11-18",
        paymentStatus: "paid",
        paymentMethod: "vietqr",
        productsRevenue: 100000,
        deliveryFeeCustomer: 30000,
        orderTotal: 130000,
        receivingAccount: "VietinBank",
      },
      {
        reference: "B",
        source: "shop",
        city: "Da Lat",
        seller: "Hộ kinh doanh Sister Flower",
        branch: "Main",
        createdAt: "2026-11-18",
        paymentStatus: "pending",
        paymentMethod: "vietqr",
        productsRevenue: 200000,
        deliveryFeeCustomer: 0,
        orderTotal: 200000,
        receivingAccount: "",
      },
    ];
    const summary = summarizePaidRevenue(rows);
    assert.equal(summary.orderCount, 1);
    assert.equal(summary.gross, 130000);
    const csv = paymentsReportToCsv(rows);
    assert.match(csv, /reference/);
    assert.match(csv, /"A"/);
  });
});
