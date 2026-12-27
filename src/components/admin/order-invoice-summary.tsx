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

  return (
    <section className={s.compact} aria-label={c.title} data-testid="order-invoice-summary">
      <div className={s.between}>
        <strong>{c.title}</strong>
        <span className={`${s.badge} ${evaluation.status === "issued" ? s.good : evaluation.status === "failed" ? s.bad : ""}`}>
          {invoiceStatusLabel(evaluation.status, t)}
        </span>
      </div>
      <div>
        {t.billing[billing.type]}
        {finance && billing.type !== "retail" ? (
          <span> · {billing.name}{billing.taxId ? ` · ${billing.taxId}` : ""}</span>
        ) : null}
      </div>
      {finance && current?.invoiceNumber ? (
        <div>{c.number}: {current.invoiceSeries} / {current.invoiceNumber}</div>
      ) : null}
      {finance
        ? official.filter((i) => i.lastError || i.needsReview).map((i) => (
            <p key={i.id} className={s.error}>
              {i.needsReview ? `${c.needsReview}: ${invoiceMessage(i.reviewReason, t)} ` : ""}
              {i.lastError ? invoiceMessage(i.lastError, t) : ""}
            </p>
          ))
        : null}
      {error ? <p className="admin-banner-err" role="alert">{invoiceMessage(error, t)}</p> : null}
      {saved ? <p className="admin-banner-ok" role="status">{c.saved}</p> : null}
      {finance ? (
        <>
          <div className={s.actions}>
            <Link className="admin-btn secondary" href={`/admin/invoices/${order.id}`}>{c.details}</Link>
            {current && docs[0]?.pdf ? (
              <a className="admin-btn secondary" href={`/api/admin/invoices/${current.id}/pdf`}>{c.downloadPdf}</a>
            ) : null}
            {current && docs[0]?.xml ? (
              <a className="admin-btn secondary" href={`/api/admin/invoices/${current.id}/xml`}>{c.downloadXml}</a>
            ) : null}
            {current?.viewUrl ? (
              <a className="admin-btn secondary" href={current.viewUrl} target="_blank" rel="noopener noreferrer">{c.openLookup}</a>
            ) : null}
          </div>
          {canEditBilling(staff.role) && !official.length ? (
            <details className={s.details} open={Boolean(error)}>
              <summary>{c.editBilling}</summary>
              <div className={s.body}>
                <form action={saveOrderBillingAction} className={s.form}>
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
                  />
                  <div className={s.actions}>
                    <button type="submit" className="admin-btn">{c.saveBilling}</button>
                  </div>
                </form>
              </div>
            </details>
          ) : null}
          {official.length ? <p className={s.muted}>{c.locked}</p> : null}
        </>
      ) : null}
      {staff.role === "florist" ? (
        <details className={s.details}>
          <summary>{c.recordDelivery}</summary>
          <div className={s.body}>
            <FinanceDeliveryForm orderId={order.id} t={t} manager={false} returnTo="order" />
          </div>
        </details>
      ) : null}
    </section>
  );
}

