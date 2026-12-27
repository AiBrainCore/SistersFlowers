import type { RegistryRow } from "./registry";
import { withoutDuplicateCodPayment } from "@/lib/duplicate-cod-payment";
import { readBilling } from "./billing";
import type { SellerSnapshot } from "@/lib/sellers";

type Cell = string | number | null | undefined;

export function csvCell(value: Cell) {
  if (value === null || value === undefined) return '""';
  if (typeof value === "number") return String(value);
  // Prevent spreadsheet formulas in text supplied by customers or staff.
  const safe = /^[\s]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function csv(header: string[], rows: Cell[][]) {
  return "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : "");

/** One row per order. Payments and invoices are separate columns, never additional sales. */
export function accountingOrdersCsv(rows: RegistryRow[]) {
  return csv(
    [
      "order_reference",
      "sale_code",
      "source",
      "seller_id",
      "seller_name",
      "seller_tax_code",
      "currency",
      "order_created_at",
      "order_status",
      "payment_status",
      "handover_type",
      "handed_over_at",
      "order_value",
      "recognized_sale_value",
      "advances_received",
      "final_and_other_payments_received",
      "total_received",
      "refunds",
      "outstanding",
      "invoice_status",
      "invoice_number",
      "invoice_series",
      "invoice_issued_at",
      "invoice_total",
      "invoice_tax",
      "invoice_adjustments",
      "buyer_type",
      "buyer_name",
      "buyer_tax_code",
      "needs_review",
      "data_notes",
    ],
    rows.map((r) => {
      const o = r.order;
      const seller = r.current
        ? (r.current.sellerSnapshot as unknown as SellerSnapshot)
        : r.evaluation.seller;
      const buyer = r.current ? readBilling(r.current.buyerSnapshot) : r.evaluation.billing;
      const adjustments = r.official
        .filter((i) => i.kind === "adjustment" && ["issued", "adjusted"].includes(i.status))
        .reduce((sum, i) => sum + i.total, 0);
      const notes = [
        r.payments.estimated ? "payment_derived_from_order_status" : "",
        r.payments.legacyCod ? "cod_not_confirmed_as_received" : "",
        r.payments.legacyRefund ? "legacy_refund_amount_unknown" : "",
        r.payments.sellerMismatch ? "payment_seller_mismatch" : "",
        r.evaluation.handover.legacy ? "handover_from_status_history" : "",
        ...r.evaluation.blockers.filter((b) => b !== "awaiting_handover"),
      ].filter(Boolean);
      return [
        o.reference,
        o.saleCode,
        o.source,
        seller?.sellerId,
        seller?.legalNameVi,
        seller?.taxCode,
        "VND",
        iso(o.createdAt),
        o.status,
        o.paymentStatus,
        r.evaluation.handover.handedOverAt ? r.evaluation.handover.kind : "",
        iso(r.evaluation.handover.handedOverAt),
        o.deliveryTotal,
        r.evaluation.handover.handedOverAt && o.status !== "cancelled" ? o.deliveryTotal : 0,
        r.payments.advances,
        r.payments.finalPayments + r.payments.otherPayments,
        r.payments.received,
        r.payments.refunds,
        o.status === "cancelled" ? 0 : r.payments.outstanding,
        r.evaluation.status,
        r.current?.invoiceNumber,
        r.current?.invoiceSeries,
        iso(r.current?.issuedAt),
        r.current?.total,
        r.current?.taxTotal,
        adjustments,
        buyer.type,
        buyer.name,
        buyer.taxId,
        r.attention ? "yes" : "no",
        [...new Set(notes)].join("; "),
      ];
    }),
  );
}

export type AccountingEvent = {
  id: string;
  orderReference: string;
  sellerId: string;
  sellerTaxCode: string;
  type:
    | "sale"
    | "advance_payment"
    | "final_payment"
    | "other_payment"
    | "refund"
    | "invoice"
    | "invoice_adjustment"
    | "invoice_replacement";
  occurredAt: string;
  currency: "VND";
  amount: number;
  tax: number | null;
  reference: string;
};

/** Provider-neutral event stream for a future accounting integration. */
export function accountingEvents(rows: RegistryRow[]): AccountingEvent[] {
  const result: AccountingEvent[] = [];
  for (const r of rows) {
    const o = r.order;
    const seller = r.evaluation.seller;
    const add = (
      id: string,
      type: AccountingEvent["type"],
      at: Date,
      amount: number,
      tax: number | null = null,
      reference = "",
    ) =>
      result.push({
        id,
        orderReference: o.saleCode || o.reference,
        sellerId: seller?.sellerId || "",
        sellerTaxCode: seller?.taxCode || "",
        type,
        occurredAt: at.toISOString(),
        currency: "VND",
        amount,
        tax,
        reference,
      });

    if (r.evaluation.handover.handedOverAt && o.status !== "cancelled") {
      add(`sale:${o.id}`, "sale", r.evaluation.handover.handedOverAt, o.deliveryTotal);
    }
    for (const p of withoutDuplicateCodPayment(o.payments)) {
      if (p.status !== "confirmed") continue;
      if (p.kind === "cod" && o.paymentStatus !== "paid") continue;
      add(
        `payment:${p.id}`,
        p.kind === "deposit"
          ? "advance_payment"
          : p.kind === "full" || p.kind === "balance" || p.kind === "cod"
            ? "final_payment"
            : "other_payment",
        p.seenAt || p.createdAt,
        p.amount,
        null,
        p.reference || "",
      );
    }
    if (r.payments.estimated) {
      add(
        `payment-derived:${o.id}`,
        r.payments.advances ? "advance_payment" : "final_payment",
        o.updatedAt,
        r.payments.received,
        null,
        "derived_from_order_status",
      );
    }
    for (const e of o.financeEvents) {
      if (e.type === "refund") add(`refund:${e.id}`, "refund", e.occurredAt, -(e.amount || 0));
    }
    for (const i of r.official) {
      if (!i.issuedAt || !["issued", "adjusted", "replaced"].includes(i.status)) continue;
      add(
        `invoice:${i.id}`,
        i.kind === "adjustment"
          ? "invoice_adjustment"
          : i.kind === "replacement"
            ? "invoice_replacement"
            : "invoice",
        i.issuedAt,
        i.total,
        i.taxTotal,
        [i.invoiceSeries, i.invoiceNumber].filter(Boolean).join("/"),
      );
    }
  }
  return result.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}

export function accountingEventsCsv(rows: RegistryRow[]) {
  return csv(
    ["event_id", "order_reference", "seller_id", "seller_tax_code", "event_type", "occurred_at", "currency", "amount", "tax", "reference"],
    accountingEvents(rows).map((e) => [
      e.id,
      e.orderReference,
      e.sellerId,
      e.sellerTaxCode,
      e.type,
      e.occurredAt,
      e.currency,
      e.amount,
      e.tax,
      e.reference,
    ]),
  );
}

/** Future accounting systems implement this interface; export does not depend on one vendor. */
export interface AccountingExporter {
  export(events: AccountingEvent[]): Promise<{ accepted: string[]; rejected: Array<{ id: string; error: string }> }>;
}
