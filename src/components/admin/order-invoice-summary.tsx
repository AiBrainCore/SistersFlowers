import Link from "next/link";
import { prisma } from "@/lib/db";
import type { AdminDictionary, AdminLocale } from "@/i18n/admin-dictionaries";
import { canEditBilling, canViewFinance, findFinanceOrder, type FinanceStaff } from "@/lib/invoices/access";
import { readBilling } from "@/lib/invoices/billing";
import { evaluateInvoice } from "@/lib/invoices/evaluation";
import { invoiceOrderInclude } from "@/lib/invoices/engine";
import { invoiceMessage, invoiceStatusLabel } from "@/lib/invoices/labels";
import { InvoiceDetailsFields } from "@/components/invoice-details-fields";
import { saveOrderBillingAction } from "@/app/admin/invoices/actions";
import s from "@/app/admin/invoices/invoices.module.css";
import compact from "./order-payment-compact.module.css";
import { OrderInvoiceCancel, OrderInvoiceEditor } from "./order-invoice-editor";
import { FinanceDeliveryForm } from "./finance-delivery-form";

export async function OrderInvoiceSummary({
  orderId,
  staff,
  t,
  locale,
  error,
  saved,
}: {
  orderId: string;
  staff: FinanceStaff;
  t: AdminDictionary;
  locale: AdminLocale;
  error?: string;
  saved?: boolean;
}) {
  const c = t.invoices;
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: invoiceOrderInclude });
  if (!order) return null;
  const config = order.sellerId
    ? await prisma.sellerInvoiceConfig.findUnique({ where: { sellerId: order.sellerId } })
    : null;
  const evaluation = evaluateInvoice({
    order,
    events: order.financeEvents,
    history: order.statusHistory,
    invoices: order.invoices,
    config,
  });
  const finance = canViewFinance(staff.role) && Boolean(await findFinanceOrder(staff, orderId));
  const official = order.invoices.filter((i) => i.mode === "official");
  const current = [...official].reverse().find((i) => i.kind !== "adjustment") || null;
  const billing = current ? readBilling(current.buyerSnapshot) : evaluation.billing;
  const docs = current
    ? await prisma.$queryRaw<Array<{ pdf: boolean; xml: boolean }>>`
        SELECT ("pdfData" IS NOT NULL) AS pdf, ("xmlData" IS NOT NULL) AS xml
        FROM "Invoice" WHERE "id" = ${current.id}
      `
    : [];

  const u = t.orders.compact;
  const buyerType =
    billing.type === "business" ? u.company : billing.type === "individual" ? u.individual : u.retail;

  return (
    <section className={compact.invoice} aria-label={u.invoice} data-testid="order-invoice-summary">
      <div className={compact.invoiceInfo}>
        <span className={compact.invoiceIcon} aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2h9l5 5v15H6z" />
            <path d="M14 2v6h6M9 13h7M9 17h5" />
          </svg>
        </span>
        <div className={compact.invoiceText}>
          <div className={compact.invoiceHeading}>
            <strong className={compact.invoiceTitle}>{u.invoice}</strong>
            <span className={`${compact.status} ${evaluation.status === "issued" ? compact.paid : evaluation.status === "failed" ? s.bad : compact.pending}`}>
              {evaluation.status === "not_issued" ? u.notIssued : invoiceStatusLabel(evaluation.status, t)}
            </span>
          </div>
          <span className={compact.invoiceBuyer}>
            {u.invoiceBuyer}: {buyerType}
            {finance && billing.type !== "retail" ? (
              <span> · {billing.name}{billing.taxId ? ` · ${billing.taxId}` : ""}</span>
            ) : null}
          </span>
          {finance && current?.invoiceNumber ? (
            <span className={compact.invoiceNumber}>
              {current.invoiceSeries} / {current.invoiceNumber}
            </span>
          ) : null}
        </div>
      </div>

      {finance ? (
        <OrderInvoiceEditor
          editLabel={canEditBilling(staff.role) && !official.length ? u.editBuyer : undefined}
          initialOpen={Boolean(error)}
          revision={evaluation.billing.revision}
          error={error}
          actions={<>

          <Link href={`/admin/invoices/${order.id}`} className={compact.manageInvoice}>
            {u.manageInvoice}
            <span aria-hidden="true">→</span>
          </Link>
          {current && docs[0]?.pdf ? (
            <a href={`/api/admin/invoices/${current.id}/pdf`}>{c.downloadPdf}</a>
          ) : null}
          {current && docs[0]?.xml ? (
            <a href={`/api/admin/invoices/${current.id}/xml`}>{c.downloadXml}</a>
          ) : null}
          {current?.viewUrl ? (
            <a href={current.viewUrl} target="_blank" rel="noopener noreferrer">{c.openLookup}</a>
          ) : null}
          </>}
        >
                  <form action={saveOrderBillingAction} className={compact.invoiceForm}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="returnTo" value="order" />
                    <input type="hidden" name="revision" value={evaluation.billing.revision} />
                    <InvoiceDetailsFields
                      key={evaluation.billing.revision}
                      copy={t.billing}
                      locale={locale}
                      initial={evaluation.billing}
                      staff
                      mode="edit"
                      compactCopy={u}
                    />
                    <div className={compact.formActions}>
                      <OrderInvoiceCancel label={u.cancel} />
                      <button type="submit" className="admin-btn admin-btn-sm">{u.save}</button>
                    </div>
                  </form>
        </OrderInvoiceEditor>
      ) : null}

      {finance
        ? official.filter((i) => i.lastError || i.needsReview).map((i) => (
            <p key={i.id} className={`${s.error} ${compact.invoiceFull}`}>
              {i.needsReview ? `${c.needsReview}: ${invoiceMessage(i.reviewReason, t)} ` : ""}
              {i.lastError ? invoiceMessage(i.lastError, t) : ""}
            </p>
          ))
        : null}
      {error ? <p className={`admin-banner-err ${compact.invoiceFull}`} role="alert">{invoiceMessage(error, t)}</p> : null}
      {saved ? <p className={`admin-banner-ok ${compact.invoiceFull}`} role="status">{c.saved}</p> : null}
      {finance && official.length ? (
        <details className={`${compact.help} ${compact.invoiceFull}`}>
          <summary aria-label={u.help} title={u.help}>i</summary>
          <p>{c.locked}</p>
        </details>
      ) : null}
      {staff.role === "florist" ? (
        <details className={compact.invoiceFull}>
          <summary>{c.recordDelivery}</summary>
          <div className={s.body}>
            <FinanceDeliveryForm orderId={order.id} t={t} manager={false} returnTo="order" />
          </div>
        </details>
      ) : null}
    </section>
  );
}
