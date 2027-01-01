import { prisma } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { withoutDuplicateCodPayment } from "@/lib/duplicate-cod-payment";
import {
  orderCitySlug,
  orderWhereForCityScope,
  type CityScope,
} from "@/lib/staff-roles";

export type DashRange = "day" | "week" | "month" | "year12" | "all" | "custom";
export type DashCity = "all" | "dalat" | "danang";

export type DashBucket = {
  key: string;
  label: string;
  revenue: number;
  orders: number;
  items: number;
  danang: number;
  dalat: number;
  danangRevenue: number;
  dalatRevenue: number;
};

/** Flower and product amount. Delivery fee stays in the order total. */
export function orderProductValue(
  deliveryTotal: number,
  deliveryFee: number | null | undefined,
) {
  return Math.max(0, deliveryTotal - Math.max(0, deliveryFee ?? 0));
}

export function dashboardPaymentsReceived(
  payments: Parameters<typeof withoutDuplicateCodPayment>[0],
): number {
  return withoutDuplicateCodPayment(payments).reduce((sum, p) => sum + (p.amount || 0), 0);
}

/** Round a chart maximum up to 1, 2, or 5 times a power of ten. */
export function chartCeiling(max: number) {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const exp = Math.floor(Math.log10(max));
  const base = 10 ** exp;
  const n = max / base;
  const nice = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return nice * base;
}

export type DashboardStats = {
  range: DashRange;
  city: DashCity;
  from: Date;
  to: Date;
  orderCount: number;
  /** Sum of product amounts, without delivery fees. */
  revenue: number;
  /** Sum of delivery fees on non-cancelled orders. */
  deliveryFees: number;
  /** Sum of OrderPayment.amount for orders in range (authoritative collected). */
  paymentsReceived: number;
  /** Max(0, order value − payments received) across non-cancelled orders. */
  outstanding: number;
  itemQty: number;
  avgTicket: number;
  cancelledCount: number;
  danangCount: number;
  dalatCount: number;
  buckets: DashBucket[];
};

const TZ = "Asia/Saigon";
const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
});
const monthFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ, year: "numeric", month: "2-digit",
});

function ymdInTz(d: Date) {
  return dayFormatter.format(d);
}

function startOfDaySaigon(ymd: string) {
  // Interpret Y-M-D as midnight in Asia/Saigon (UTC+7, no DST).
  return new Date(`${ymd}T00:00:00+07:00`);
}

function addDaysYmd(ymd: string, days: number) {
  const base = startOfDaySaigon(ymd);
  base.setUTCDate(base.getUTCDate() + days);
  return ymdInTz(base);
}

function parseYmd(value: string | null | undefined) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return value;
}

export function resolveDashCity(
  requested: string | null | undefined,
  staffScope: CityScope,
): DashCity {
  if (staffScope === "dalat" || staffScope === "danang") return staffScope;
  if (requested === "dalat" || requested === "danang") return requested;
  return "all";
}

export function resolveDashRange(input: {
  range?: string | null;
  from?: string | null;
  to?: string | null;
}): { range: DashRange; from: Date; to: Date; fromYmd: string; toYmd: string } {
  const today = ymdInTz(new Date());
  const rawRange = (input.range || "week").trim();
  const range: DashRange =
    rawRange === "day" ||
    rawRange === "week" ||
    rawRange === "month" ||
    rawRange === "year12" ||
    rawRange === "all" ||
    rawRange === "custom"
      ? rawRange
      : "week";

  let fromYmd = today;
  let toYmd = today;

  if (range === "day") {
    fromYmd = today;
    toYmd = today;
  } else if (range === "week") {
    fromYmd = addDaysYmd(today, -6);
    toYmd = today;
  } else if (range === "month") {
    // One calendar month ending today, adapting to 28–31 day months.
    const [year, month, day] = today.split("-").map(Number);
    const previousMonthLastDay = new Date(Date.UTC(year, month - 1, 0)).getUTCDate();
    const previous = new Date(Date.UTC(year, month - 2, Math.min(day, previousMonthLastDay)));
    fromYmd = addDaysYmd(previous.toISOString().slice(0, 10), 1);
    toYmd = today;
  } else if (range === "all") {
    fromYmd = "1970-01-01";
    toYmd = today;
  } else if (range === "year12") {
    const d = startOfDaySaigon(today);
    d.setUTCMonth(d.getUTCMonth() - 11);
    d.setUTCDate(1);
    fromYmd = ymdInTz(d);
    toYmd = today;
  } else {
    fromYmd = parseYmd(input.from) || addDaysYmd(today, -6);
    toYmd = parseYmd(input.to) || today;
    if (fromYmd > toYmd) {
      const tmp = fromYmd;
      fromYmd = toYmd;
      toYmd = tmp;
    }
  }

  const from = startOfDaySaigon(fromYmd);
  const to = new Date(startOfDaySaigon(toYmd).getTime() + 24 * 60 * 60 * 1000 - 1);
  return { range, from, to, fromYmd, toYmd };
}

function bucketKey(createdAt: Date, range: DashRange) {
  if (range === "year12" || range === "all") {
    return monthFormatter.format(createdAt);
  }
  return ymdInTz(createdAt);
}

function bucketLabel(key: string, range: DashRange, locale: string) {
  if ((range === "year12" || range === "all") && /^\d{4}-\d{2}$/.test(key)) {
    const [y, m] = key.split("-").map(Number);
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", {
      month: "short",
      year: "2-digit",
    }).format(new Date(Date.UTC(y, m - 1, 1)));
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    const [y, m, d] = key.split("-").map(Number);
    return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", {
      day: "2-digit",
      month: "short",
    }).format(new Date(Date.UTC(y, m - 1, d)));
  }
  return key;
}

function enumerateKeys(fromYmd: string, toYmd: string, range: DashRange) {
  const keys: string[] = [];
  if (range === "year12" || range === "all") {
    let cursor = `${fromYmd.slice(0, 7)}`;
    const end = toYmd.slice(0, 7);
    while (cursor <= end) {
      keys.push(cursor);
      const [y, m] = cursor.split("-").map(Number);
      const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
      cursor = next;
    }
    return keys;
  }
  let cursor = fromYmd;
  while (cursor <= toYmd) {
    keys.push(cursor);
    cursor = addDaysYmd(cursor, 1);
  }
  return keys;
}

type DashboardCursor = { id: string; createdAt: Date };

/** Keyset order includes the timestamp so each batch avoids a cursor lookup. */
export async function* dashboardOrderBatches<T extends DashboardCursor>(
  load: (cursor?: DashboardCursor) => Promise<T[]>,
  batchSize: number,
): AsyncGenerator<T[]> {
  let cursor: DashboardCursor | undefined;
  while (true) {
    const batch = await load(cursor);
    if (!batch.length) return;
    yield batch;
    if (batch.length < batchSize) return;
    const last = batch[batch.length - 1];
    cursor = { id: last.id, createdAt: last.createdAt };
  }
}

type DashboardSqlOrder = DashboardCursor & {
  status: string;
  deliveryTotal: number;
  deliveryFee: number | null;
  zone: string;
  citySlug: string | null;
  payments: {
    amount: number;
    kind: string;
    status: string;
    note: string | null;
    createdAt: string;
  }[];
};

export async function loadDashboardStats(input: {
  staffScope: CityScope;
  city: DashCity;
  range: DashRange;
  from: Date;
  to: Date;
  fromYmd: string;
  toYmd: string;
  locale: string;
}): Promise<DashboardStats> {
  const scopedCity = input.staffScope === "both"
    ? input.city
    : input.staffScope;
  const cityWhere = scopedCity === "all"
    ? orderWhereForCityScope("both")
    : orderWhereForCityScope(scopedCity);

  let from = input.from;
  let fromYmd = input.fromYmd;
  let bucketRange = input.range;
  if (input.range === "all") {
    const first = await prisma.order.findFirst({
      where: { ...cityWhere, createdAt: { lte: input.to } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });
    fromYmd = first ? ymdInTz(first.createdAt) : input.toYmd;
    from = startOfDaySaigon(fromYmd);
    const days = (input.to.getTime() - from.getTime()) / 86400000;
    bucketRange = days > 62 ? "all" : "custom";
  }

  const rangeWhere = {
    ...cityWhere,
    createdAt: { gte: from, lte: input.to },
  };

  // Keep the per-query working set bounded while avoiding excess relation
  // round trips on long ranges. This remains independent of total history.
  const batchSize = 1000;
  const loadOrders = (cursor?: DashboardCursor) => prisma.$queryRaw<DashboardSqlOrder[]>`
    WITH page AS (
      SELECT o.id, o.status, o."deliveryTotal", o."deliveryFee",
             o."createdAt", o.zone, c.slug AS "citySlug"
      FROM "Order" o
      LEFT JOIN "Branch" b ON b.id = o."branchId"
      LEFT JOIN "City" c ON c.id = b."cityId"
      WHERE o."createdAt" >= ${from} AND o."createdAt" <= ${input.to}
        ${scopedCity === "all" ? Prisma.empty : Prisma.sql`
          AND (
            c.slug = ${scopedCity}
            OR (o."branchId" IS NULL AND o.zone IN (
              ${scopedCity}, ${`pickup:${scopedCity}`}, ${`studio:${scopedCity}`}
            ))
          )
        `}
        ${cursor ? Prisma.sql`AND (o."createdAt", o.id) > (${cursor.createdAt}, ${cursor.id})` : Prisma.empty}
      ORDER BY o."createdAt" ASC, o.id ASC
      LIMIT ${batchSize}
    )
    SELECT page.*,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'amount', p.amount, 'kind', p.kind, 'status', p.status,
          -- Prisma interprets timestamp(3) as UTC. JSON's naive timestamp
          -- lacks a zone, so mark it UTC before reconstructing Date in Node.
          'note', p.note, 'createdAt',
          to_char(p."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
        ))
        FROM "OrderPayment" p WHERE p."orderId" = page.id
      ), '[]'::jsonb) AS payments
    FROM page ORDER BY page."createdAt" ASC, page.id ASC
  `;
  const itemSumPromise = prisma.orderItem.aggregate({
    where: {
      order: {
        ...rangeWhere,
        status: { not: "cancelled" },
      },
    },
    _sum: { qty: true },
  });

  const keys = enumerateKeys(fromYmd, input.toYmd, bucketRange);
  const map = new Map<string, DashBucket>();
  for (const key of keys) {
    map.set(key, {
      key,
      label: bucketLabel(key, bucketRange, input.locale),
      revenue: 0,
      orders: 0,
      items: 0,
      danang: 0,
      dalat: 0,
      danangRevenue: 0,
      dalatRevenue: 0,
    });
  }

  let orderCount = 0;
  let revenue = 0;
  let deliveryFees = 0;
  let paymentsReceived = 0;
  let outstanding = 0;
  let cancelledCount = 0;
  let danangCount = 0;
  let dalatCount = 0;

  for await (const orders of dashboardOrderBatches(loadOrders, batchSize)) {
    for (const order of orders) {
      if (order.status === "cancelled") {
        cancelledCount += 1;
        continue;
      }
      orderCount += 1;
      const fee = Math.max(0, order.deliveryFee ?? 0);
      const productValue = orderProductValue(order.deliveryTotal, fee);
      revenue += productValue;
      deliveryFees += fee;
      const paid = dashboardPaymentsReceived(order.payments.map((payment) => ({
        ...payment,
        createdAt: new Date(payment.createdAt),
      })));
      paymentsReceived += paid;
      outstanding += Math.max(0, order.deliveryTotal - paid);
      const citySlug = orderCitySlug({
        zone: order.zone,
        branch: order.citySlug ? { city: { slug: order.citySlug } } : null,
      });
      if (citySlug === "dalat") dalatCount += 1;
      else if (citySlug === "danang") danangCount += 1;

      const key = bucketKey(order.createdAt, bucketRange);
      const bucket = map.get(key);
      if (!bucket) continue;
      bucket.orders += 1;
      bucket.revenue += productValue;
      if (citySlug === "dalat") {
        bucket.dalat += 1;
        bucket.dalatRevenue += productValue;
      } else if (citySlug === "danang") {
        bucket.danang += 1;
        bucket.danangRevenue += productValue;
      }
    }
  }

  const itemSum = await itemSumPromise;
  const itemQty = itemSum._sum.qty || 0;
  // Spread item qty across buckets by order share (chart secondary series).
  if (orderCount > 0 && itemQty > 0) {
    for (const bucket of map.values()) {
      if (!bucket.orders) continue;
      bucket.items = Math.round((itemQty * bucket.orders) / orderCount);
    }
  }

  return {
    range: input.range,
    city: scopedCity,
    from: input.from,
    to: input.to,
    orderCount,
    revenue,
    deliveryFees,
    paymentsReceived,
    outstanding,
    itemQty,
    avgTicket: orderCount ? Math.round(revenue / orderCount) : 0,
    cancelledCount,
    danangCount,
    dalatCount,
    buckets: keys.map((key) => map.get(key)!),
  };
}

