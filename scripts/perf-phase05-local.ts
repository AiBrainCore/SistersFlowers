/**
 * Isolated Phase 05 acceptance probe. Never points at a remote database.
 * DATABASE_URL and DIRECT_URL must both name the dedicated local database.
 * Run: DATABASE_URL=... DIRECT_URL=... node --expose-gc --import tsx scripts/perf-phase05-local.ts
 */
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { PrismaClient } from "@prisma/client";

const expectedDb = "sf_perf_02bd";
for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
  assert.ok(process.env[name], `${name} is required`);
  const url = new URL(process.env[name]);
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname), `${name} must be local`);
  assert.equal(url.pathname, `/${expectedDb}`, `${name} must use ${expectedDb}`);
}

type Metrics = { queries: number; queryMs: number; resultBytes: number; maxResultBytes: number };
let active: Metrics | null = null;
const raw = new PrismaClient({
  log: [{ emit: "event", level: "query" }, "error"],
});
raw.$on("query", (event) => {
  if (active) {
    active.queries++;
    active.queryMs += event.duration;
  }
});
const db = raw.$extends({
  query: {
    async $queryRaw({ args, query }) {
      const result = await query(args);
      if (active) {
        const bytes = Buffer.byteLength(JSON.stringify(result));
        active.resultBytes += bytes;
        active.maxResultBytes = Math.max(active.maxResultBytes, bytes);
      }
      return result;
    },
    $allModels: {
      async $allOperations({ args, query }) {
        const result = await query(args);
        if (active) {
          // Logical JSON payload, not wire bytes: Prisma's actual binary protocol differs.
          const bytes = Buffer.byteLength(JSON.stringify(result));
          active.resultBytes += bytes;
          active.maxResultBytes = Math.max(active.maxResultBytes, bytes);
        }
        return result;
      },
    },
  },
});
(globalThis as { prisma?: unknown }).prisma = db;

async function main() {
const { buildPaymentsReport, exportPaymentsReport, summarizePaymentsReport, paymentsReportToCsv } =
  await import("../src/lib/payments/reporting");
const { loadDashboardStats, dashboardPaymentsReceived, orderProductValue } =
  await import("../src/lib/admin-dashboard-stats");
const { orderWhereForCityScope, orderCitySlug } = await import("../src/lib/staff-roles");
const { resolveAdminCityView, citySlugForAdminView } = await import("../src/lib/admin-city-context");
const { roleAtLeast } = await import("../src/lib/staff-roles");
assert.equal(roleAtLeast("manager", "manager"), true);
assert.equal(roleAtLeast("viewer", "manager"), false);
assert.equal(roleAtLeast("accountant", "manager"), false);
assert.equal(citySlugForAdminView(resolveAdminCityView("danang", "dalat")), "danang");
assert.equal(citySlugForAdminView(resolveAdminCityView("dalat", "all")), "dalat");
console.log(JSON.stringify({ rbac: "role gate and both forced city views passed" }));

const cities = ["danang", "dalat"] as const;
const cityIds = ["perf-city-danang", "perf-city-dalat"];
const branchIds = ["perf-branch-danang", "perf-branch-dalat"];
const sellerIds = ["perf-seller-danang", "perf-seller-dalat"];
const epoch = Date.parse("2026-01-01T00:00:00Z");
const created = (i: number) => new Date(epoch + i * 60_000);
const total = 10_501;

// Only this isolated DB is mutated. Never use a production URL, even for setup.
for (let c = 0; c < 2; c++) {
  await db.city.upsert({
    where: { id: cityIds[c] },
    create: { id: cityIds[c], slug: cities[c], nameEn: cities[c], nameVi: cities[c] },
    update: {},
  });
  await db.seller.upsert({
    where: { id: sellerIds[c] },
    create: { id: sellerIds[c], slug: `perf-${cities[c]}`, legalNameVi: `Synthetic ${cities[c]}` },
    update: {},
  });
  await db.branch.upsert({
    where: { id: branchIds[c] },
    create: {
      id: branchIds[c], cityId: cityIds[c], sellerId: sellerIds[c],
      slug: `perf-${cities[c]}`, nameEn: cities[c], nameVi: cities[c],
    },
    update: {},
  });
}
if ((await db.order.count({ where: { reference: { startsWith: "PERF02BD-" } } })) === 0) {
  for (let start = 0; start < total; start += 500) {
    const end = Math.min(start + 500, total);
    await db.order.createMany({
      data: Array.from({ length: end - start }, (_, offset) => {
        const i = start + offset;
        const c = i % 2;
        return {
          id: `perf-order-${String(i).padStart(6, "0")}`,
          reference: `PERF02BD-${String(i).padStart(6, "0")}`,
          source: "studio", branchId: i % 17 === 0 ? null : branchIds[c],
          sellerId: sellerIds[c], zone: i % 19 === 0 && i % 17 !== 0 ? cities[1 - c] : cities[c],
          locale: "vi", customerName: "Synthetic only", phone: "0000000000", address: "Synthetic",
          subtotal: 100_000 + i, deliveryFee: i % 7 === 0 ? null : 20_000,
          deliveryTotal: 120_000 + i, paymentStatus: i % 3 === 0 ? "pending" : "paid",
          status: i % 11 === 0 ? "cancelled" : "new", createdAt: created(i),
        };
      }),
    });
    await db.orderItem.createMany({
      data: Array.from({ length: end - start }, (_, offset) => ({
        id: `perf-item-${String(start + offset).padStart(6, "0")}`,
        orderId: `perf-order-${String(start + offset).padStart(6, "0")}`,
        slug: "synthetic", name: "Synthetic", price: 100_000, qty: 1 + (start + offset) % 3,
        image: "",
      })),
    });
    await db.orderPayment.createMany({
      data: Array.from({ length: end - start }, (_, offset) => ({
        id: `perf-payment-${String(start + offset).padStart(6, "0")}`,
        orderId: `perf-order-${String(start + offset).padStart(6, "0")}`,
        kind: "full", amount: (start + offset) % 3 === 0 ? 0 : 50_000,
      })),
    });
  }
}
assert.equal(await db.order.count({ where: { reference: { startsWith: "PERF02BD-" } } }), total);
assert.equal(await db.order.count(), total, "benchmark database must contain only synthetic orders");

// Boundary tie exercises the (createdAt, id) keyset, and historical COD
// exercises the exact two-payment dedupe rule on every repeatable run.
await db.order.update({
  where: { id: "perf-order-001000" }, data: { createdAt: created(999) },
});
await db.orderPayment.update({
  where: { id: "perf-payment-000001" },
  data: { kind: "cod", amount: 350_000, note: "Recorded at create", createdAt: created(1) },
});
await db.orderPayment.upsert({
  where: { id: "perf-confirm-000001" },
  create: {
    id: "perf-confirm-000001", orderId: "perf-order-000001", kind: "full",
    amount: 350_000, note: "Marked paid by admin", createdAt: created(2),
  },
  update: {},
});

// Reproduce the current PR head's bounded ORM loader before this optimization.
// The same production financial functions below compute its results.
async function priorBatchedDashboard(from: Date, to: Date, city: "all" | "danang" | "dalat" = "all") {
  const where = {
    ...orderWhereForCityScope(city === "all" ? "both" : city),
    createdAt: { gte: from, lte: to },
  };
  const itemSumPromise = db.orderItem.aggregate({
    where: { order: { ...where, status: { not: "cancelled" } } },
    _sum: { qty: true },
  });
  let cursor: string | undefined;
  const totals = {
    active: 0, cancelled: 0, productRevenue: 0, deliveryFees: 0,
    received: 0, outstanding: 0, danang: 0, dalat: 0,
  };
  while (true) {
    const orders = await db.order.findMany({
      where, select: {
        id: true, status: true, deliveryTotal: true, deliveryFee: true,
        createdAt: true, zone: true,
        branch: { select: { city: { select: { slug: true } } } },
        payments: { select: { amount: true, kind: true, status: true, note: true, createdAt: true } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 1000,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const order of orders) {
      if (order.status === "cancelled") { totals.cancelled++; continue; }
      totals.active++;
      const fee = Math.max(0, order.deliveryFee ?? 0);
      totals.productRevenue += orderProductValue(order.deliveryTotal, fee);
      totals.deliveryFees += fee;
      const received = dashboardPaymentsReceived(order.payments);
      totals.received += received;
      totals.outstanding += Math.max(0, order.deliveryTotal - received);
      const slug = orderCitySlug(order);
      if (slug === "danang") totals.danang++;
      if (slug === "dalat") totals.dalat++;
    }
    if (orders.length < 1000) break;
    cursor = orders[orders.length - 1].id;
  }
  return { ...totals, itemQty: (await itemSumPromise)._sum.qty || 0 };
}

function assertFinancialParity(
  before: Awaited<ReturnType<typeof priorBatchedDashboard>>,
  after: Awaited<ReturnType<typeof loadDashboardStats>>,
) {
  assert.deepEqual(before, {
    active: after.orderCount, cancelled: after.cancelledCount, productRevenue: after.revenue,
    deliveryFees: after.deliveryFees, received: after.paymentsReceived,
    outstanding: after.outstanding, danang: after.danangCount,
    dalat: after.dalatCount, itemQty: after.itemQty,
  });
}

async function measure<T>(label: string, operation: () => Promise<T>): Promise<T> {
  global.gc?.();
  const readBlocks = async () => {
    await raw.$queryRawUnsafe("SELECT pg_stat_clear_snapshot()::text");
    const [stats] = await raw.$queryRawUnsafe<{ blks_read: bigint }[]>(
      "SELECT blks_read FROM pg_stat_database WHERE datname = current_database()",
    );
    return stats.blks_read;
  };
  const beforeBlocks = await readBlocks();
  const before = process.memoryUsage().rss;
  let peak = before;
  const timer = setInterval(() => { peak = Math.max(peak, process.memoryUsage().rss); }, 1);
  const measurements: Metrics = { queries: 0, queryMs: 0, resultBytes: 0, maxResultBytes: 0 };
  active = measurements;
  const start = performance.now();
  try {
    const value = await operation();
    const ms = performance.now() - start;
    peak = Math.max(peak, process.memoryUsage().rss);
    active = null;
    const afterBlocks = await readBlocks();
    console.log(JSON.stringify({
      label, elapsedMs: +ms.toFixed(2), ...measurements, queryMs: +measurements.queryMs.toFixed(2),
      // pg_stat_database counts physical buffer reads (cache misses) per DB;
      // cached reads aren't physical disk I/O. Counters may flush asynchronously.
      physicalReadBytes: Number(afterBlocks - beforeBlocks) * 8192,
      rssBefore: before, rssPeak: peak, rssDelta: peak - before,
    }));
    return value;
  } finally {
    active = null;
    clearInterval(timer);
  }
}

for (const size of [2_101, 5_101, 10_501]) {
  const from = created(0);
  const to = created(size - 1);
  const filter = { from, to };
  const legacyReport = await measure(`pre.report.${size}`, () =>
    db.order.findMany({
      where: { createdAt: { gte: from, lte: to } },
      include: {
        branch: { include: { city: true } }, seller: true,
        paymentIntents: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { createdAt: "desc" }, take: 2_000,
    }));
  const summary = await measure(`post.report.${size}`, async () => {
    const [sum, page] = await Promise.all([summarizePaymentsReport(filter), buildPaymentsReport(filter)]);
    assert.equal(sum.total, size);
    assert.equal(page.length, 50);
    return sum;
  });
  const expectedPaid = Array.from({ length: size }, (_, i) => i).filter((i) => i % 3 !== 0);
  assert.equal(summary.orderCount, expectedPaid.length);
  assert.equal(summary.gross, expectedPaid.reduce((n, i) => n + 120_000 + i, 0));
  assert.equal(summary.productsRevenue, expectedPaid.reduce((n, i) => n + 100_000 + i, 0));
  assert.equal(summary.deliveryFees, expectedPaid.filter((i) => i % 7 !== 0).length * 20_000);
  assert.equal(legacyReport.length, 2_000);

  const legacyDashboard = await measure(`pre.dashboard.${size}`, async () => {
    const [orders, itemSum] = await Promise.all([
      db.order.findMany({
        where: { createdAt: { gte: from, lte: to } },
        select: {
          id: true, status: true, deliveryTotal: true, deliveryFee: true, createdAt: true, zone: true,
          branch: { select: { city: { select: { slug: true } } } },
          payments: { select: { amount: true, kind: true, status: true, note: true, createdAt: true } },
        },
        orderBy: { createdAt: "asc" }, take: 5_000,
      }),
      db.orderItem.aggregate({
        where: { order: { createdAt: { gte: from, lte: to }, status: { not: "cancelled" } } },
        _sum: { qty: true },
      }),
    ]);
    return { orders, itemQty: itemSum._sum.qty };
  });
  const stats = await measure(`post.dashboard.${size}`, () =>
    loadDashboardStats({
      staffScope: "both", city: "all", range: "custom",
      from, to, fromYmd: "2026-01-01", toYmd: to.toISOString().slice(0, 10), locale: "en",
    }));
  const live = Array.from({ length: size }, (_, i) => i).filter((i) => i % 11 !== 0);
  assert.equal(stats.orderCount, live.length);
  assert.equal(stats.cancelledCount, size - live.length);
  assert.equal(stats.revenue, live.reduce((n, i) => n + 120_000 + i - (i % 7 === 0 ? 0 : 20_000), 0));
  assert.equal(stats.paymentsReceived, live.filter((i) => i % 3 !== 0).length * 50_000 + 300_000);
  assert.equal(stats.itemQty, live.reduce((n, i) => n + 1 + i % 3, 0));
  assert.equal(legacyDashboard.orders.length, Math.min(5_000, size));
  assert.equal(legacyDashboard.itemQty, stats.itemQty);
  if (size <= 5_000) {
    assert.equal(legacyDashboard.orders.filter((o) => o.status !== "cancelled").length, stats.orderCount);
  }
  const legacyLive = legacyDashboard.orders.filter((o) => o.status !== "cancelled");
  console.log(JSON.stringify({
    size,
    financial: {
      preReport: {
        loaded: legacyReport.length,
        paidCount: legacyReport.filter((o) => ["paid", "deposit"].includes(o.paymentStatus)).length,
        gross: legacyReport.filter((o) => ["paid", "deposit"].includes(o.paymentStatus))
          .reduce((n, o) => n + o.deliveryTotal, 0),
      },
      postReport: summary,
      preDashboard: {
        loaded: legacyDashboard.orders.length,
        active: legacyLive.length,
        productRevenue: legacyLive.reduce((n, o) => n + orderProductValue(o.deliveryTotal, o.deliveryFee), 0),
        received: legacyLive.reduce((n, o) => n + dashboardPaymentsReceived(o.payments), 0),
        itemQty: legacyDashboard.itemQty,
      },
      postDashboard: {
        active: stats.orderCount, productRevenue: stats.revenue, deliveryFees: stats.deliveryFees,
        received: stats.paymentsReceived, outstanding: stats.outstanding, itemQty: stats.itemQty,
        cancelled: stats.cancelledCount, danang: stats.danangCount, dalat: stats.dalatCount,
      },
    },
  }));
}

const fullFrom = created(0);
const fullTo = created(total - 1);
for (let repeat = 1; repeat <= 3; repeat++) {
  const scope = "all" as const;
  const inputs = {
    staffScope: scope === "all" ? "both" as const : scope,
    city: scope, range: "custom" as const, from: fullFrom, to: fullTo,
    fromYmd: "2026-01-01", toYmd: fullTo.toISOString().slice(0, 10), locale: "en",
  };
  const before = await measure(`prior.batched.${scope}.${repeat}`, () =>
    priorBatchedDashboard(fullFrom, fullTo, scope));
  const after = await measure(`optimized.batched.${scope}.${repeat}`, () => loadDashboardStats(inputs));
  assertFinancialParity(before, after);
}
for (const scope of cities) {
  const before = await priorBatchedDashboard(fullFrom, fullTo, scope);
  const after = await loadDashboardStats({
    staffScope: scope, city: scope, range: "custom", from: fullFrom, to: fullTo,
    fromYmd: "2026-01-01", toYmd: fullTo.toISOString().slice(0, 10), locale: "en",
  });
  assertFinancialParity(before, after);
  console.log(JSON.stringify({ cityScope: scope, financialParity: "passed", active: after.orderCount }));
}
const forced = await loadDashboardStats({
  staffScope: "danang", city: "dalat", range: "custom", from: fullFrom, to: fullTo,
  fromYmd: "2026-01-01", toYmd: fullTo.toISOString().slice(0, 10), locale: "en",
});
assert.equal(forced.city, "danang");
assert.equal(forced.orderCount, 4773);
console.log(JSON.stringify({ forcedCityScope: "danang", requested: "dalat", active: forced.orderCount }));

for (const city of cities) {
  const cityIndex = cities.indexOf(city);
  const expected = Array.from({ length: total }, (_, i) => i).filter((i) => i % 2 === cityIndex);
  const [sum, page] = await Promise.all([
    summarizePaymentsReport({ citySlug: city }), buildPaymentsReport({ citySlug: city }),
  ]);
  assert.equal(sum.total, expected.length, `${city} includes unbranched legacy orders`);
  assert.equal(page.length, 50);
  await measure(`post.export.${city}`, async () => {
    let rows = 0;
    let bytes = Buffer.byteLength(`${paymentsReportToCsv([])}\n`);
    const refs = new Set<string>();
    for await (const batch of exportPaymentsReport({ citySlug: city })) {
      assert.ok(batch.length <= 200);
      rows += batch.length;
      bytes += Buffer.byteLength(`${paymentsReportToCsv(batch).split("\n").slice(1).join("\n")}\n`);
      for (const row of batch) {
        assert.equal(row.city === "" || row.city.toLowerCase() === city, true);
        assert.equal(row.seller, `Synthetic ${city}`);
        assert.ok(!refs.has(row.reference));
        refs.add(row.reference);
      }
    }
    assert.equal(rows, expected.length);
    console.log(JSON.stringify({ city, csvRows: rows, csvBytes: bytes, uniqueReferences: refs.size }));
  });
}
await raw.$disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await raw.$disconnect();
  process.exitCode = 1;
});
