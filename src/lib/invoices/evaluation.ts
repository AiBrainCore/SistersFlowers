import type { SellerSnapshot } from "@/lib/sellers";
import { withoutDuplicateCodPayment } from "@/lib/duplicate-cod-payment";
import { readBilling } from "./billing";

export const INVOICE_STATUSES = [
  "not_issued",
  "ready_to_issue",
  "processing",
  "issued",
  "failed",
  "adjusted",
  "replaced",
] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export type FinanceEventLike = {
  type: string;
  occurredAt: Date;
  recordedAt?: Date;
  sequence?: number;
  amount?: number | null;
};

/** Pure parser so this module can be used without loading the database client. */
export function frozenSeller(order: {
  sellerId: string | null;
  sellerSnapshot: string | null;
}): { seller: SellerSnapshot | null; error: string | null } {
  if (!order.sellerId || !order.sellerSnapshot) {
    return { seller: null, error: "seller_missing" };
  }
  try {
    const seller = JSON.parse(order.sellerSnapshot) as SellerSnapshot;
    if (!seller || seller.sellerId !== order.sellerId) {
      return { seller: null, error: "seller_mismatch" };
    }
    if (!seller.legalNameVi?.trim() || !seller.taxCode?.trim() || !seller.addressVi?.trim()) {
      return { seller: null, error: "seller_missing" };
    }
    return { seller, error: null };
  } catch {
    return { seller: null, error: "seller_missing" };
  }
}

export function handoverState(
  order: { status: string; fulfillment: string },
  events: FinanceEventLike[],
  legacyHistory: Array<{ toStatus: string; createdAt: Date }> = [],
) {
  const sorted = [...events].sort(
    (a, b) =>
      (a.sequence ?? 0) - (b.sequence ?? 0) ||
      (a.recordedAt?.getTime() ?? 0) - (b.recordedAt?.getTime() ?? 0),
  );
  let handedOverAt: Date | null = null;
  let delivery: "none" | "arrived" | "refused" | "redelivery" | "handed_over" = "none";
  for (const event of sorted) {
    switch (event.type) {
      case "handed_over":
        handedOverAt = event.occurredAt;
        delivery = "handed_over";
        break;
      case "handover_corrected":
        if (handedOverAt) handedOverAt = event.occurredAt;
        break;
      case "handover_reverted":
        handedOverAt = null;
        delivery = "none";
        break;
      case "arrived":
        if (!handedOverAt) delivery = "arrived";
        break;
      case "refused":
        handedOverAt = null;
        delivery = "refused";
        break;
      case "redelivery":
        handedOverAt = null;
        delivery = "redelivery";
        break;
    }
  }
  const completed = order.status === "delivered" || order.status === "completed";
  const hasHandoverEvents = sorted.some((e) =>
    ["handed_over", "handover_reverted", "refused", "redelivery"].includes(e.type),
  );
  let legacy = false;
  if (!hasHandoverEvents && completed) {
    const correction = sorted.filter((e) => e.type === "handover_corrected").pop();
    const history = [...legacyHistory]
      .filter((h) => h.toStatus === "delivered" || h.toStatus === "completed")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    if (correction || history[0]) {
      handedOverAt = correction ? correction.occurredAt : history[0].createdAt;
      delivery = "handed_over";
      legacy = !correction;
    }
  }
  return {
    handedOverAt: completed ? handedOverAt : null,
    delivery,
    legacy,
    kind: order.fulfillment === "pickup" ? ("pickup" as const) : ("delivery" as const),
  };
}

export type EvaluatedOrder = {
  id: string;
  source: string;
  status: string;
  fulfillment: string;
  sellerId: string | null;
  sellerSnapshot: string | null;
  billingDetails: unknown;
  financeTracked: boolean;
  deliveryTotal: number;
};

/** Only orders completed or cancelled before the finance module are historical. */
export function isHistoricalInvoiceOrder(
  order: { financeTracked: boolean; status: string },
  events: Array<{ type: string }>,
) {
  if (order.financeTracked) return false;
  if (events.length > 0) return false;
  return ["delivered", "completed", "cancelled"].includes(order.status);
}

export function evaluateInvoice(input: {
  order: EvaluatedOrder;
  events: FinanceEventLike[];
  history?: Array<{ toStatus: string; createdAt: Date }>;
  invoices?: Array<{
    kind: string;
    mode: string;
    status: string;
    createdAt: Date;
  }>;
  config?: { allowRetail: boolean } | null;
}) {
  const { order } = input;
  const handover = handoverState(order, input.events, input.history);
  const { seller, error: sellerError } = frozenSeller(order);
  const billing = readBilling(order.billingDetails);
  const blockers: string[] = [];

  if (order.status === "cancelled") blockers.push("order_cancelled");
  else if (handover.delivery === "refused") blockers.push("delivery_refused");
  else if (handover.delivery === "redelivery") blockers.push("redelivery");
  else if (!handover.handedOverAt) blockers.push("awaiting_handover");

  if (sellerError) blockers.push(sellerError);
  if (order.deliveryTotal <= 0) blockers.push("amount_invalid");
  if (billing.type === "retail" && input.config && !input.config.allowRetail) {
    blockers.push("retail_disabled");
  }
  if (order.source === "workshop") blockers.push("service_timing_unconfirmed");

  const official = (input.invoices || [])
    .filter((i) => i.mode === "official")
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const original = official.find((i) => i.kind === "original");

  let status: InvoiceStatus;
  if (original) {
    const replacements = official.filter((i) => i.kind === "replacement");
    const latest = replacements[replacements.length - 1];
    status = (latest || original).status as InvoiceStatus;
  } else {
    status = blockers.length ? "not_issued" : "ready_to_issue";
  }

  return {
    status,
    blockers,
    seller,
    billing,
    handover,
    historical: isHistoricalInvoiceOrder(order, input.events),
    canIssue: !original && blockers.length === 0,
  };
}

export type PaymentLike = {
  kind: string;
  amount: number;
  status: string;
  sellerId?: string | null;
  note?: string | null;
  createdAt?: Date;
};

/** Separate order value, money received, refunds, and invoices. Never sum them as sales. */
export function paymentSummary(
  order: {
    deliveryTotal: number;
    paymentStatus: string;
    depositAmount: number;
    sellerId: string | null;
  },
  payments: PaymentLike[],
  events: FinanceEventLike[],
) {
  const confirmed = withoutDuplicateCodPayment(payments).filter((p) => p.status === "confirmed");
  let advances = 0;
  let finalPayments = 0;
  let otherPayments = 0;
  let legacyCod = false;
  for (const p of confirmed) {
    if (p.kind === "cod") {
      // Studio COD creates a row at order creation; it is not proof that cash arrived.
      if (order.paymentStatus === "paid") {
        finalPayments += p.amount;
      } else {
        legacyCod = true;
      }
      continue;
    }
    if (p.kind === "deposit") advances += p.amount;
    else if (p.kind === "balance" || p.kind === "full") finalPayments += p.amount;
    else otherPayments += p.amount;
  }
  let received = advances + finalPayments + otherPayments;
  let estimated = false;
  if (received === 0 && !legacyCod && (order.paymentStatus === "paid" || order.paymentStatus === "deposit")) {
    received =
      order.paymentStatus === "paid"
        ? order.deliveryTotal
        : Math.max(0, order.depositAmount);
    estimated = received > 0;
    if (order.paymentStatus === "deposit") advances = received;
    else finalPayments = received;
  }
  const refunds = events
    .filter((e) => e.type === "refund")
    .reduce((sum, e) => sum + Math.max(0, e.amount || 0), 0);
  const legacyRefund = order.paymentStatus === "refunded" && refunds === 0;
  const outstanding = Math.max(0, order.deliveryTotal - received);
  return {
    advances,
    finalPayments,
    otherPayments,
    received,
    refunds,
    outstanding,
    estimated,
    legacyCod,
    legacyRefund,
    exceptions: payments.filter((p) => p.status !== "confirmed").length,
    sellerMismatch: payments.some(
      (p) => p.sellerId && order.sellerId && p.sellerId !== order.sellerId,
    ),
  };
}
