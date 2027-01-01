import { prisma } from "@/lib/db";
import { orderWhereForCityScope } from "@/lib/staff-roles";
import type { Prisma } from "@prisma/client";

export type PaymentsReportRow = {
  reference: string;
  source: string;
  city: string;
  seller: string;
  branch: string;
  createdAt: string;
  paymentStatus: string;
  paymentMethod: string;
  productsRevenue: number;
  deliveryFeeCustomer: number;
  orderTotal: number;
  receivingAccount: string;
};

export type PaymentsReportFilter = {
  citySlug?: string | null;
  from?: Date | null;
  to?: Date | null;
};

export function paymentsReportWhere(input: PaymentsReportFilter): Prisma.OrderWhereInput {
  return {
    ...(input.from || input.to
      ? {
          createdAt: {
            ...(input.from ? { gte: input.from } : {}),
            ...(input.to ? { lte: input.to } : {}),
          },
        }
      : {}),
    // Keep the same authorization boundary as the order board and dashboard:
    // legacy orders without a branch belong to their recorded zone.
    ...(input.citySlug
      ? input.citySlug === "danang" || input.citySlug === "dalat"
        ? orderWhereForCityScope(input.citySlug)
        : { branch: { city: { slug: input.citySlug } } }
      : {}),
  };
}

export const PAYMENTS_REPORT_PAGE_SIZE = 50;
const EXPORT_BATCH_SIZE = 200;

const reportSelect = {
  id: true,
  reference: true,
  source: true,
  createdAt: true,
  paymentStatus: true,
  paymentMethod: true,
  subtotal: true,
  deliveryFee: true,
  deliveryTotal: true,
  branch: { select: { nameEn: true, city: { select: { nameEn: true } } } },
  seller: { select: { legalNameVi: true } },
  paymentIntents: {
    orderBy: { createdAt: "desc" },
    take: 1,
    select: { accountSnapshot: true },
  },
} satisfies Prisma.OrderSelect;

type ReportOrder = Prisma.OrderGetPayload<{ select: typeof reportSelect }>;

function reportRows(orders: ReportOrder[]): PaymentsReportRow[] {
  return orders.map((o) => {
    const customerFee = o.deliveryFee ?? 0;
    let account = "";
    const snap = o.paymentIntents[0]?.accountSnapshot;
    if (snap) {
      try {
        const parsed = JSON.parse(snap) as {
          bankName?: string;
          accountNumber?: string;
        };
        account = [parsed.bankName, parsed.accountNumber]
          .filter(Boolean)
          .join(" ");
      } catch {
        account = "";
      }
    }
    return {
      reference: o.reference,
      source: o.source,
      city: o.branch?.city.nameEn || "",
      seller: o.seller?.legalNameVi || "",
      branch: o.branch?.nameEn || "",
      createdAt: o.createdAt.toISOString(),
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod || "",
      productsRevenue: o.subtotal,
      deliveryFeeCustomer: customerFee,
      orderTotal: o.deliveryTotal,
      receivingAccount: account,
    };
  });
}

export function reportPageNumber(raw: string | undefined) {
  const page = Number(raw);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100000) : 1;
}

export async function buildPaymentsReport(
  input: PaymentsReportFilter,
  page = 1,
): Promise<PaymentsReportRow[]> {
  const orders = await prisma.order.findMany({
    where: paymentsReportWhere(input),
    select: reportSelect,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAYMENTS_REPORT_PAGE_SIZE,
    take: PAYMENTS_REPORT_PAGE_SIZE,
  });
  return reportRows(orders);
}

/** Match summarizePaidRevenue's paid/deposit statuses and monetary fields over ALL rows. */
export async function summarizePaymentsReport(input: PaymentsReportFilter) {
  const [total, paid] = await Promise.all([
    prisma.order.count({ where: paymentsReportWhere(input) }),
    prisma.order.aggregate({
      where: {
        AND: [paymentsReportWhere(input), { paymentStatus: { in: ["paid", "deposit"] } }],
      },
      _count: { _all: true },
      _sum: { subtotal: true, deliveryFee: true, deliveryTotal: true },
    }),
  ]);
  return {
    total,
    orderCount: paid._count._all,
    productsRevenue: paid._sum.subtotal ?? 0,
    deliveryFees: paid._sum.deliveryFee ?? 0,
    gross: paid._sum.deliveryTotal ?? 0,
  };
}

/** Cursor batches keep exports complete without loading the entire report into memory. */
export async function* reportOrderBatches<T extends { id: string }>(
  load: (cursor?: string) => Promise<T[]>,
  batchSize: number,
): AsyncGenerator<T[]> {
  let cursor: string | undefined;
  while (true) {
    const orders = await load(cursor);
    if (!orders.length) return;
    yield orders;
    if (orders.length < batchSize) return;
    cursor = orders[orders.length - 1].id;
  }
}

export async function* exportPaymentsReport(input: PaymentsReportFilter) {
  const load = (cursor?: string) =>
    prisma.order.findMany({
      where: paymentsReportWhere(input),
      select: reportSelect,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: EXPORT_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
  for await (const orders of reportOrderBatches(load, EXPORT_BATCH_SIZE)) {
    yield reportRows(orders);
  }
}

export function paymentsReportToCsv(rows: PaymentsReportRow[]) {
  const header = [
    "reference",
    "source",
    "city",
    "seller",
    "branch",
    "createdAt",
    "paymentStatus",
    "paymentMethod",
    "productsRevenue",
    "deliveryFeeCustomer",
    "orderTotal",
    "receivingAccount",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.reference,
        r.source,
        r.city,
        r.seller,
        r.branch,
        r.createdAt,
        r.paymentStatus,
        r.paymentMethod,
        r.productsRevenue,
        r.deliveryFeeCustomer,
        r.orderTotal,
        r.receivingAccount,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
  }
  return lines.join("\n");
}

/** Only count paid/deposit as received revenue in summaries. */
export function summarizePaidRevenue(rows: PaymentsReportRow[]) {
  const paid = rows.filter((r) =>
    ["paid", "deposit"].includes(r.paymentStatus),
  );
  return {
    orderCount: paid.length,
    productsRevenue: paid.reduce((s, r) => s + r.productsRevenue, 0),
    deliveryFees: paid.reduce((s, r) => s + r.deliveryFeeCustomer, 0),
    gross: paid.reduce((s, r) => s + r.orderTotal, 0),
  };
}
