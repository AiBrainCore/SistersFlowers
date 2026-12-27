import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { formatVnd } from "@/data/products";
import { canEditBilling, canViewFinance, findFinanceOrder } from "@/lib/invoices/access";
import { readBilling } from "@/lib/invoices/billing";
import { evaluateInvoice, paymentSummary } from "@/lib/invoices/evaluation";
import { invoiceOrderInclude } from "@/lib/invoices/engine";
import { buildInvoiceLines, type InvoiceLine } from "@/lib/invoices/tax";
import { resolveVietnameseItemNames } from "@/lib/invoices/item-names";
import { financeTime, invoiceMessage, invoiceStatusLabel } from "@/lib/invoices/labels";
import type { SellerSnapshot } from "@/lib/sellers";
import { InvoiceDetailsFields } from "@/components/invoice-details-fields";
import { FinanceDeliveryForm } from "@/components/admin/finance-delivery-form";
import {
  clarifyInvoiceItemNameAction,
  markInvoiceReviewedAction,
  recordFinanceEventAction,
  registerExternalInvoiceAction,
  saveOrderBillingAction,
} from "../actions";
import s from "../invoices.module.css";

export const dynamic = "force-dynamic";

export default async function AdminInvoiceDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invoiceError?: string; invoiceSaved?: string }>;
}) {
  const staff = await requireStaff();
  if (!canViewFinance(staff.role)) redirect("/admin?denied=1");
  const { id } = await params;
  if (!(await findFinanceOrder(staff, id))) notFound();
  const { locale, t } = await getAdminT();
  const c = t.invoices;
  const query = await searchParams;
  const order = await prisma.order.findUniqueOrThrow({
    where: { id },
    include: { ...invoiceOrderInclude, payments: { orderBy: { createdAt: "asc" } } },
  });
  const official = order.invoices.filter((i) => i.mode === "official");
  const [config, rules, files, attempts, audits] = await Promise.all([
    order.sellerId ? prisma.sellerInvoiceConfig.findUnique({ where: { sellerId: order.sellerId } }) : null,
    order.sellerId ? prisma.sellerTaxRule.findMany({ where: { sellerId: order.sellerId } }) : [],
    prisma.$queryRaw<Array<{ id: string; pdf: boolean; xml: boolean }>>`
      SELECT "id", ("pdfData" IS NOT NULL) AS pdf, ("xmlData" IS NOT NULL) AS xml
      FROM "Invoice" WHERE "orderId" = ${id} AND "mode" = 'official'
    `,
    prisma.invoiceAttempt.findMany({
      where: { invoice: { orderId: id, mode: "official" } },
      orderBy: { startedAt: "asc" },
    }),
    prisma.staffAuditLog.findMany({
      where: {
        entityType: "order",
        entityId: id,
        OR: [
          { action: { startsWith: "order.billing" } },
          { action: { startsWith: "order.invoice" } },
        ],
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  const evaluation = evaluateInvoice({
    order,
    events: order.financeEvents,
    history: order.statusHistory,
    invoices: order.invoices,
    config,
  });
  const payments = paymentSummary(order, order.payments, order.financeEvents);
  const current = [...official].reverse().find((i) => i.kind !== "adjustment") || null;
  const billing = current ? readBilling(current.buyerSnapshot) : evaluation.billing;
  const seller = current ? (current.sellerSnapshot as unknown as SellerSnapshot) : evaluation.seller;
  const resolvedItems = await resolveVietnameseItemNames(prisma, order.items);
  const missingNames = resolvedItems.filter((item) => !item.nameVi);
  const preview = buildInvoiceLines(
    { ...order, items: resolvedItems },
    evaluation.seller?.sellerId || null,
    rules,
    evaluation.handover.handedOverAt || order.createdAt,
  );
  const lines: InvoiceLine[] = current ? (current.lines as unknown as InvoiceLine[]) : preview.lines;
  const manager = canEditBilling(staff.role);
  const owner = staff.role === "owner";
  const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : formatVnd(n, locale));

  const eventLabels: Record<string, string> = {
    handed_over: c.handedOver,
    handover_corrected: c.handoverCorrected,
    handover_reverted: c.handoverReverted,
    arrived: c.arrived,
    refused: c.refused,
    redelivery: c.redeliveryEvent,
    refund: c.refund,
    invoice_mismatch: c.invoiceMismatchEvent,
  };

  const externalFields = (
    <>
      <div className={s.grid}>
        <label className="admin-field">
          <span>{c.documentAmount} *</span>
          <input type="number" step="1" name="documentTotal" required />
        </label>
        <label className="admin-field"><span>{c.number} *</span><input name="invoiceNumber" required maxLength={64} /></label>
        <label className="admin-field"><span>{c.series} *</span><input name="invoiceSeries" required maxLength={64} /></label>
        <label className="admin-field"><span>{c.template}</span><input name="invoiceTemplate" maxLength={64} /></label>
        <label className="admin-field"><span>{c.authorityCode}</span><input name="taxAuthorityCode" maxLength={128} /></label>
        <label className="admin-field"><span>{c.issuedAt} (UTC+7) *</span><input type="datetime-local" name="issuedAt" required /></label>
        <label className="admin-field"><span>{c.viewUrl}</span><input type="url" name="viewUrl" placeholder="https://" /></label>
        <label className="admin-field"><span>{c.pdf}</span><input type="file" name="pdf" accept="application/pdf,.pdf" /></label>
        <label className="admin-field"><span>{c.xml}</span><input type="file" name="xml" accept="application/xml,text/xml,.xml" /></label>
      </div>
      <input type="hidden" name="confirmedSellerId" value={seller?.sellerId || ""} />
      <label className={s.check}>
        <input type="checkbox" name="confirmSeller" required />
        <span>{c.documentSeller}: {seller ? `${seller.legalNameVi} · ${seller.taxCode}` : c.unknownSeller}</span>
      </label>
      <label className={s.check}>
        <input type="checkbox" name="acceptMismatchForReview" />
        <span>{c.registerMismatch}</span>
      </label>
    </>
  );

  return (
    <AdminShell title={`${c.title} · ${order.saleCode || order.reference}`} section="invoices" hideCityBar>
      <div className={s.stack}>
        <div className={s.actions}>
          <Link className="admin-btn secondary" href="/admin/invoices">← {c.back}</Link>
          {staff.role !== "accountant" ? (
            <Link className="admin-btn secondary" href={`/admin/orders/${order.id}`}>{c.openOrder}</Link>
          ) : null}
        </div>
        {query.invoiceError ? <p className="admin-banner-err" role="alert">{invoiceMessage(query.invoiceError, t)}</p> : null}
        {query.invoiceSaved ? <p className="admin-banner-ok" role="status">{c.saved}</p> : null}

        <section className={`admin-card ${s.card}`}>
          <div className={s.between}>
            <h2>{c.invoice}</h2>
            <span className={s.badge}>{invoiceStatusLabel(evaluation.status, t)}</span>
          </div>
          <dl className={s.facts}>
            <div><dt>{c.seller}</dt><dd>{seller ? `${seller.legalNameVi} · ${seller.taxCode}` : c.unknownSeller}</dd></div>
            <div>
              <dt>{c.buyer}</dt>
              <dd>
                {t.billing[billing.type]}
                {billing.type !== "retail" ? (
                  <>
                    <br />{billing.name}
                    {billing.taxId ? <><br />{billing.taxId}</> : null}
                    {billing.address ? <><br />{billing.address}, {billing.country}</> : null}
                    {billing.contactName ? <><br />{billing.contactName}</> : null}
                  </>
                ) : null}
                {billing.payerName ? <><br />{t.billing.payerName}: {billing.payerName}</> : null}
                <br />
                {billing.sendEmail ? `${c.emailYes}: ${billing.email}` : c.emailNo}
              </dd>
            </div>
            <div>
              <dt>{order.fulfillment === "pickup" ? c.pickup : c.delivery}</dt>
              <dd>
                {evaluation.handover.handedOverAt
                  ? financeTime(evaluation.handover.handedOverAt, locale)
                  : invoiceMessage(evaluation.blockers.find((b) => ["order_cancelled", "delivery_refused", "redelivery"].includes(b)) || "awaiting_handover", t)}
                {evaluation.handover.legacy ? <p className={s.muted}>{c.legacyHandover}</p> : null}
              </dd>
            </div>
            <div><dt>{c.amount}</dt><dd>{money(order.deliveryTotal)}</dd></div>
          </dl>
          {!official.length && evaluation.blockers.length ? (
            <ul className={s.muted}>
              {evaluation.blockers.map((b) => <li key={b}>{invoiceMessage(b, t)}</li>)}
            </ul>
          ) : null}
          {!official.length && preview.errors.length ? (
            <ul className={s.muted}>
              {preview.errors.filter((e) => !evaluation.blockers.includes(e)).map((e) => <li key={e}>{invoiceMessage(e, t)}</li>)}
            </ul>
          ) : null}
        </section>

        {manager && !official.length ? (
          <details className={s.details}>
            <summary>{c.editBilling}</summary>
            <div className={s.body}>
              <form action={saveOrderBillingAction} className={s.form}>
                <input type="hidden" name="orderId" value={order.id} />
                <input type="hidden" name="revision" value={evaluation.billing.revision} />
                <InvoiceDetailsFields key={evaluation.billing.revision} copy={t.billing} locale={locale} initial={evaluation.billing} staff mode="edit" />
                <div className={s.actions}><button className="admin-btn" type="submit">{c.saveBilling}</button></div>
              </form>
            </div>
          </details>
        ) : null}

        <section className={`admin-card ${s.card}`}>
          <h2>{c.lines}</h2>
          {current && lines.some((line) => line.nameLanguage !== "vi") ? (
            <p className={s.muted}>{c.legacyInvoiceNames}</p>
          ) : null}
          {current && lines.some((line) => line.nameNeedsReview) ? (
            <p className={s.error}>{c.vietnameseNameRequired}</p>
          ) : null}
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead><tr><th>{c.product}</th><th>{c.quantity}</th><th>{c.discount}</th><th>{c.amount}</th><th>{c.tax}</th></tr></thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index}>
                    <td>{line.nameNeedsReview ? c.vietnameseNameRequired : line.name}</td>
                    <td>{line.quantity}</td>
                    <td>{money(line.discount)}</td>
                    <td>{money(line.amount)}</td>
                    <td>{line.taxAmount === null ? c.taxUnknown : money(line.taxAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {missingNames.length ? (
          <section className={`admin-card ${s.card}`}>
            <h2>{c.vietnameseName}</h2>
            <p className={s.error}>{c.vietnameseNameRequired}</p>
            <div className={s.stack}>
              {missingNames.map((item) => (
                <div key={item.id}>
                  <p>{item.name}</p>
                  {manager ? (
                    <form action={clarifyInvoiceItemNameAction} className={s.form}>
                      <input type="hidden" name="orderId" value={order.id} />
                      <input type="hidden" name="itemId" value={item.id} />
                      <label className="admin-field">
                        <span>{c.vietnameseName}</span>
                        <input name="nameVi" required maxLength={250} />
                      </label>
                      <div className={s.actions}>
                        <button className="admin-btn secondary" type="submit">{c.saveVietnameseName}</button>
                      </div>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <section className={`admin-card ${s.card}`}>
          <h2>{c.payments}</h2>
          <dl className={s.facts}>
            <div><dt>{c.advances}</dt><dd>{money(payments.advances)}</dd></div>
            <div><dt>{c.finalPayments}</dt><dd>{money(payments.finalPayments + payments.otherPayments)}</dd></div>
            <div><dt>{c.received}</dt><dd>{money(payments.received)}</dd></div>
            <div><dt>{c.refund}</dt><dd>{money(payments.refunds)}</dd></div>
            <div><dt>{c.outstanding}</dt><dd>{money(order.status === "cancelled" ? 0 : payments.outstanding)}</dd></div>
          </dl>
          {payments.estimated ? <p className={s.muted}>{c.estimatedPayment}</p> : null}
          {payments.legacyCod ? <p className={s.muted}>{c.codPending}</p> : null}
          {payments.legacyRefund ? <p className={s.error}>{c.legacyRefund}</p> : null}
          {payments.exceptions ? <p className={s.error}>{c.paymentExceptions}</p> : null}
          {payments.sellerMismatch ? <p className={s.error}>{c.sellerMismatch}</p> : null}
        </section>

        <section className={`admin-card ${s.card}`}>
          <h2>{c.documents}</h2>
          <div className={s.stack}>
            {!official.length ? <p className={s.muted}>{c.noDocuments}</p> : null}
            {official.map((invoice) => {
              const file = files.find((f) => f.id === invoice.id);
              return (
                <article key={invoice.id} className={s.details}>
                  <div style={{ padding: 14 }} className={s.form}>
                    <div className={s.between}>
                      <strong>
                        {invoice.kind === "adjustment" ? c.adjustment : invoice.kind === "replacement" ? c.replacement : c.original}
                        {invoice.invoiceNumber ? ` · ${invoice.invoiceSeries} / ${invoice.invoiceNumber}` : ""}
                      </strong>
                      <span className={s.badge}>{invoiceStatusLabel(invoice.status, t)}</span>
                    </div>
                    <div>{money(invoice.total)} · {c.tax}: {invoice.taxTotal === null ? c.taxUnknown : money(invoice.taxTotal)}</div>
                    <p className={s.muted}>
                      {c.issuedAt}: {financeTime(invoice.issuedAt, locale)} · {invoice.provider === "external" ? c.manualSource : `${c.apiSource}: ${invoice.provider}`}
                    </p>
                    {invoice.reason ? <p className={s.muted}>{c.reason}: {invoice.reason}</p> : null}
                    {invoice.lastError ? <p className={s.error}>{invoiceMessage(invoice.lastError, t)}</p> : null}
                    {invoice.needsReview ? <p className={s.error}>{c.needsReview}: {invoiceMessage(invoice.reviewReason, t)}</p> : null}
                    <div className={s.actions}>
                      {file?.pdf ? <a className="admin-btn secondary" href={`/api/admin/invoices/${invoice.id}/pdf`}>{c.downloadPdf}</a> : null}
                      {file?.xml ? <a className="admin-btn secondary" href={`/api/admin/invoices/${invoice.id}/xml`}>{c.downloadXml}</a> : null}
                      {invoice.viewUrl ? <a className="admin-btn secondary" href={invoice.viewUrl} target="_blank" rel="noopener noreferrer">{c.openLookup}</a> : null}
                    </div>
                    {owner && invoice.needsReview ? (
                      <form action={markInvoiceReviewedAction} className={s.form}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input type="hidden" name="invoiceId" value={invoice.id} />
                        <label className="admin-field"><span>{c.reason}</span><input name="note" required maxLength={1000} /></label>
                        <div className={s.actions}><button className="admin-btn secondary" type="submit">{c.markReviewed}</button></div>
                      </form>
                    ) : null}
                    {attempts.some((a) => a.invoiceId === invoice.id) ? (
                      <details>
                        <summary>{c.attempts}</summary>
                        <ul>
                          {attempts.filter((a) => a.invoiceId === invoice.id).map((a) => (
                            <li key={a.id}>{financeTime(a.startedAt, locale)} · {a.error ? invoiceMessage(a.error, t) : a.status === "issued" ? c.issued : c.processing}</li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                </article>
              );
            })}

            {owner && !official.length && evaluation.canIssue ? (
              <details className={s.details}>
                <summary>{c.registerExternal}</summary>
                <div className={s.body}>
                  <form action={registerExternalInvoiceAction} className={s.form}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="kind" value="original" />
                    <p className={s.muted}>{c.externalHint}</p>
                    {externalFields}
                    <div className={s.actions}><button className="admin-btn" type="submit">{c.saveExternal}</button></div>
                  </form>
                </div>
              </details>
            ) : null}

            {owner && current && ["issued", "adjusted"].includes(current.status) ? (
              <details className={s.details}>
                <summary>{c.correction}</summary>
                <div className={s.body}>
                  <details className={s.details}>
                    <summary>{c.adjustment}</summary>
                    <div className={s.body}>
                      <form action={registerExternalInvoiceAction} className={s.form}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input type="hidden" name="kind" value="adjustment" />
                        <input type="hidden" name="invoiceId" value={current.id} />
                        <p className={s.muted}>{c.externalHint}</p>
                        <label className="admin-field"><span>{c.adjustmentDelta}</span><input type="number" step="1" name="adjustmentAmount" required /></label>
                        <label className="admin-field"><span>{c.reason}</span><input name="reason" required maxLength={1000} /></label>
                        {externalFields}
                        <div className={s.actions}><button className="admin-btn" type="submit">{c.saveExternal}</button></div>
                      </form>
                    </div>
                  </details>
                  <details className={s.details}>
                    <summary>{c.replacement}</summary>
                    <div className={s.body}>
                      <form action={registerExternalInvoiceAction} className={s.form}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input type="hidden" name="kind" value="replacement" />
                        <input type="hidden" name="invoiceId" value={current.id} />
                        <p className={s.muted}>{c.externalHint} {c.replacementHint}</p>
                        <label className="admin-field"><span>{c.reason}</span><input name="reason" required maxLength={1000} /></label>
                        <InvoiceDetailsFields copy={t.billing} locale={locale} initial={readBilling(current.buyerSnapshot)} staff mode="edit" />
                        {externalFields}
                        <div className={s.actions}><button className="admin-btn" type="submit">{c.saveExternal}</button></div>
                      </form>
                    </div>
                  </details>
                </div>
              </details>
            ) : null}
          </div>
        </section>

        <section className={`admin-card ${s.card}`}>
          <h2>{c.history}</h2>
          <ul className={s.list}>
            {[
              ...order.financeEvents.map((e) => ({
                id: e.id,
                at: e.recordedAt,
                text: `${eventLabels[e.type] || e.type}${e.amount ? ` · ${money(e.amount)}` : ""}`,
                detail: `${financeTime(e.occurredAt, locale)}${e.note ? ` · ${e.note}` : ""}`,
              })),
              ...audits.map((a) => ({
                id: a.id,
                at: a.createdAt,
                text:
                  a.action === "order.billing" ? c.billingChanged :
                  a.action === "order.invoice.reviewed" ? c.reviewed :
                  a.action === "order.invoice.name" ? c.vietnameseNameChanged :
                  a.action === "order.invoice.start" ? c.processing : c.issued,
                detail: `${financeTime(a.createdAt, locale)}${a.staffName ? ` · ${a.staffName}` : ""}`,
              })),
            ].sort((a, b) => a.at.getTime() - b.at.getTime()).map((item) => (
              <li key={item.id}>
                <strong>{item.text}</strong>
                <p className={s.muted}>{item.detail}</p>
              </li>
            ))}
          </ul>
          {manager ? (
            <div className={s.stack} style={{ marginTop: 12 }}>
              <details className={s.details}>
                <summary>{c.recordDelivery}</summary>
                <div className={s.body}><FinanceDeliveryForm orderId={order.id} t={t} manager returnTo="invoice" /></div>
              </details>
              <details className={s.details}>
                <summary>{c.recordRefund}</summary>
                <div className={s.body}>
                  <form action={recordFinanceEventAction} className={s.form}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="type" value="refund" />
                    <input type="hidden" name="nonce" value={randomUUID()} />
                    <p className={s.muted}>{c.refundHint}</p>
                    <div className={s.grid}>
                      <label className="admin-field"><span>VND</span><input type="number" name="amount" min={1} step={1} required /></label>
                      <label className="admin-field">
                        <span>{c.method}</span>
                        <select name="method" defaultValue="transfer">
                          <option value="transfer">{c.transfer}</option>
                          <option value="cash">{c.cash}</option>
                          <option value="other">{c.other}</option>
                        </select>
                      </label>
                      <label className="admin-field"><span>{c.actualTime}</span><input type="datetime-local" name="occurredAt" /><small className={s.muted}>{c.timeHint}</small></label>
                      <label className="admin-field"><span>{c.reason}</span><input name="note" required maxLength={1000} /></label>
                    </div>
                    <div className={s.actions}><button className="admin-btn secondary" type="submit">{c.saveRefund}</button></div>
                  </form>
                </div>
              </details>
            </div>
          ) : null}
        </section>
      </div>
    </AdminShell>
  );
}
