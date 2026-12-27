import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { financeScope, type FinanceStaff } from "./access";
import { invoiceOrderInclude } from "./engine";
import { evaluateInvoice, isHistoricalInvoiceOrder, paymentSummary, INVOICE_STATUSES } from "./evaluation";
import { buildInvoiceLines } from "./tax";
import { resolveVietnameseItemNames } from "./item-names";
import { BILLING_TYPES } from "./billing";

export type RegistryFilters = {
  from?: string;
  to?: string;
  dateBy?: string;
  seller?: string;
  q?: string;
  buyer?: string;
  status?: string;
  view?: string;
  historical?: string;
};

export function parseRegistryFilters(raw: Record<string, string | string[] | undefined> | URLSearchParams): RegistryFilters {
  const get = (key: string) => {
    const value = raw instanceof URLSearchParams ? raw.get(key) : raw[key];
    return typeof value === "string" ? value.trim().slice(0, 200) : "";
  };
  const date = (key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(get(key)) ? get(key) : "");
  return {
    from: date("from"),
    to: date("to"),
    dateBy: ["created", "handover", "issued"].includes(get("dateBy")) ? get("dateBy") : "created",
    seller: get("seller"),
    q: get("q"),
    buyer: (BILLING_TYPES as readonly string[]).includes(get("buyer")) ? get("buyer") : "",
    status: (INVOICE_STATUSES as readonly string[]).includes(get("status")) ? get("status") : "",
    view: ["missing", "attention"].includes(get("view")) ? get("view") : "",
    historical: get("historical") === "1" ? "1" : "",
  };
}

function dayStart(value: string) {
  return new Date(`${value}T00:00:00+07:00`);
}
function dayEnd(value: string) {
  return new Date(dayStart(value).getTime() + 24 * 60 * 60 * 1000);
}

export const REGISTRY_LIMIT = 5000;

export async function loadInvoiceRegistry(staff: FinanceStaff, filters: RegistryFilters) {
  const scope = await financeScope(staff);
  const and: Prisma.OrderWhereInput[] = [scope.where];
  if (filters.seller) {
    and.push(filters.seller === "unknown" ? { sellerId: null } : { sellerId: filters.seller });
  }
  const start = filters.from ? dayStart(filters.from) : null;
  const end = filters.to ? dayEnd(filters.to) : null;
  const dateBy = filters.dateBy || "created";
  if (dateBy === "created" && (start || end)) {
    and.push({
      createdAt: {
        ...(start ? { gte: start } : {}),
        ...(end ? { lt: end } : {}),
      },
    });
  }

  const orders = await prisma.order.findMany({
    where: { AND: and },
    include: {
      ...invoiceOrderInclude,
      payments: { orderBy: { createdAt: "asc" } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: REGISTRY_LIMIT + 1,
  });
  const truncated = orders.length > REGISTRY_LIMIT;
  if (truncated) orders.length = REGISTRY_LIMIT;

  const sellerIds = scope.sellers.map((s) => s.id);
  const [configs, rules] = await Promise.all([
    prisma.sellerInvoiceConfig.findMany({ where: { sellerId: { in: sellerIds } } }),
    prisma.sellerTaxRule.findMany({ where: { sellerId: { in: sellerIds } } }),
  ]);
  const configMap = new Map(configs.map((c) => [c.sellerId, c]));

  const resolvedItems = await resolveVietnameseItemNames(
    prisma,
    orders.flatMap((order) =>
      order.invoices.some((i) => i.mode === "official") ? [] : order.items,
    ),
  );
  const resolvedById = new Map(resolvedItems.map((item) => [item.id, item]));

  const all = orders.map((order) => {
    const evaluation = evaluateInvoice({
      order,
      events: order.financeEvents,
      history: order.statusHistory,
      invoices: order.invoices,
      config: order.sellerId ? configMap.get(order.sellerId) : null,
    });
    const official = order.invoices.filter((i) => i.mode === "official");
    const current =
      [...official].reverse().find((i) => i.kind !== "adjustment") || official[0] || null;
    const preview = current
      ? null
      : buildInvoiceLines(
          { ...order, items: order.items.map((item) => resolvedById.get(item.id) || item) },
          evaluation.seller?.sellerId || null,
          rules,
          evaluation.handover.handedOverAt || order.createdAt,
        );
    const payments = paymentSummary(order, order.payments, order.financeEvents);
    const attention =
      (!official.length && order.financeEvents.some((e) => e.type === "invoice_mismatch")) ||
      official.some(
        (i) =>
          i.needsReview ||
          i.status === "failed" ||
          (i.status === "processing" && Boolean(i.lastError)) ||
          (i.status === "issued" && Boolean(i.lastError)),
      ) ||
      payments.exceptions > 0 ||
      payments.sellerMismatch ||
      payments.legacyRefund;
    const historical = isHistoricalInvoiceOrder(order, order.financeEvents);
    return {
      order,
      evaluation,
      official,
      current,
      payments,
      attention,
      historical,
      taxTotal: current ? current.taxTotal : preview?.taxTotal ?? null,
      taxErrors: current ? [] : preview?.errors || [],
    };
  });

  const q = (filters.q || "").toLocaleLowerCase();
  const rows = all.filter((row) => {
    if (row.historical && filters.historical !== "1") return false;
    const billing = row.current
      ? (row.current.buyerSnapshot as unknown as typeof row.evaluation.billing)
      : row.evaluation.billing;
    if (filters.buyer && billing.type !== filters.buyer) return false;
    if (filters.status && row.evaluation.status !== filters.status) return false;
    if (filters.view === "missing") {
      const handed = Boolean(row.evaluation.handover.handedOverAt);
      if (!handed || row.official.length || row.order.status === "cancelled") return false;
    }
    if (filters.view === "attention" && !row.attention) return false;
    if (dateBy !== "created" && (start || end)) {
      const dates =
        dateBy === "handover"
          ? [row.evaluation.handover.handedOverAt]
          : row.official.map((i) => i.issuedAt);
      if (!dates.some((d) => d && (!start || d >= start) && (!end || d < end))) return false;
    }
    if (q) {
      const haystack = [
        row.order.reference,
        row.order.saleCode,
        billing.name,
        billing.taxId,
        ...row.official.flatMap((i) => {
          const b = i.buyerSnapshot as unknown as typeof billing;
          return [i.invoiceNumber, i.invoiceSeries, b?.name, b?.taxId];
        }),
      ]
        .filter(Boolean)
        .join("\n")
        .toLocaleLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
  return { rows, sellers: scope.sellers, truncated };
}

export type RegistryRow = Awaited<ReturnType<typeof loadInvoiceRegistry>>["rows"][number];

export function registryQuery(filters: RegistryFilters, extra: Record<string, string> = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value) params.set(key, value);
  }
  return params.toString();
}
