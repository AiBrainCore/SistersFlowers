import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { formatVnd } from "@/data/products";
import { canViewFinance } from "@/lib/invoices/access";
import { readBilling, BILLING_TYPES } from "@/lib/invoices/billing";
import { INVOICE_STATUSES } from "@/lib/invoices/evaluation";
import { loadInvoiceRegistry, parseRegistryFilters, registryQuery } from "@/lib/invoices/registry";
import { financeTime, invoiceMessage, invoiceStatusLabel } from "@/lib/invoices/labels";
import s from "./invoices.module.css";

export const dynamic = "force-dynamic";

export default async function AdminInvoicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const staff = await requireStaff();
  if (!canViewFinance(staff.role)) redirect("/admin?denied=1");
  const { locale, t } = await getAdminT();
  const c = t.invoices;
  const raw = await searchParams;
  const filters = parseRegistryFilters(raw);
  const { rows, sellers, truncated } = await loadInvoiceRegistry(staff, filters);
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const requested = Number(typeof raw.page === "string" ? raw.page : 1);
  const page = Number.isInteger(requested) ? Math.min(pages, Math.max(1, requested)) : 1;
  const visible = rows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <AdminShell title={c.title} section="invoices" hideCityBar>
      <div className={s.stack}>
        <div className={s.between}>
          <p className={s.muted}>{c.disabled}</p>
          {staff.role === "owner" ? (
            <div className={s.actions}>
              <Link className="admin-btn secondary" href="/admin/invoices/settings">{c.settings}</Link>
            </div>
          ) : null}
        </div>

        <nav className={s.tabs} aria-label={c.title}>
          {[
            ["", c.all],
            ["missing", c.missing],
            ["attention", c.attention],
          ].map(([view, label]) => (
            <Link
              key={view}
              href={`/admin/invoices?${registryQuery({ ...filters, view })}`}
              className={`${s.tab} ${filters.view === view ? s.tabActive : ""}`}
              aria-current={filters.view === view ? "page" : undefined}
            >
              {label}
            </Link>
          ))}
        </nav>

        <form className="admin-card" method="get" action="/admin/invoices">
          <input type="hidden" name="view" value={filters.view || ""} />
          <div className={s.filters}>
            <label className="admin-field">
              <span>{c.search}</span>
              <input name="q" defaultValue={filters.q} placeholder={c.searchHint} />
            </label>
            <label className="admin-field">
              <span>{c.seller}</span>
              <select name="seller" defaultValue={filters.seller}>
                <option value="">{c.all}</option>
                {sellers.map((seller) => (
                  <option key={seller.id} value={seller.id}>
                    {locale === "vi" ? seller.legalNameVi : seller.legalNameEn || seller.legalNameVi}
                  </option>
                ))}
                {staff.role !== "accountant" ? <option value="unknown">{c.unknownSeller}</option> : null}
              </select>
            </label>
            <label className="admin-field">
              <span>{c.buyer}</span>
              <select name="buyer" defaultValue={filters.buyer}>
                <option value="">{c.all}</option>
                {BILLING_TYPES.map((type) => <option key={type} value={type}>{t.billing[type]}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>{c.status}</span>
              <select name="status" defaultValue={filters.status}>
                <option value="">{c.all}</option>
                {INVOICE_STATUSES.map((status) => (
                  <option key={status} value={status}>{invoiceStatusLabel(status, t)}</option>
                ))}
              </select>
            </label>
            <label className="admin-field">
              <span>{c.dateBy}</span>
              <select name="dateBy" defaultValue={filters.dateBy}>
                <option value="created">{c.created}</option>
                <option value="handover">{c.handover}</option>
                <option value="issued">{c.issuedAt}</option>
              </select>
            </label>
            <label className="admin-field">
              <span>{c.from}</span>
              <input type="date" name="from" defaultValue={filters.from} />
            </label>
            <label className="admin-field">
              <span>{c.to}</span>
              <input type="date" name="to" defaultValue={filters.to} />
            </label>
            <label className={s.check}>
              <input type="checkbox" name="historical" value="1" defaultChecked={filters.historical === "1"} />
              {c.historical}
            </label>
          </div>
          <div className={s.actions} style={{ marginTop: 12 }}>
            <button type="submit" className="admin-btn">{c.filter}</button>
            <Link className="admin-btn secondary" href="/admin/invoices">{c.reset}</Link>
          </div>
        </form>

        {truncated ? <p className="admin-banner-err" role="alert">{c.truncated}</p> : null}

        <div className={s.between}>
          <strong>{c.count}: {rows.length}</strong>
          {!truncated ? (
            <div className={s.actions}>
              <a className="admin-btn secondary" href={`/api/admin/invoices/export?${registryQuery(filters, { format: "orders" })}`}>{c.exportOrders}</a>
              <a className="admin-btn secondary" href={`/api/admin/invoices/export?${registryQuery(filters, { format: "events" })}`}>{c.exportEvents}</a>
            </div>
          ) : null}
        </div>

        <div className={`admin-card ${s.tableWrap}`}>
          {visible.length ? (
            <table className={`${s.table} ${s.responsive}`}>
              <thead>
                <tr>
                  <th>{c.order}</th>
                  <th>{c.seller}</th>
                  <th>{c.buyer}</th>
                  <th>{c.amount}</th>
                  <th>{c.tax}</th>
                  <th>{c.invoice}</th>
                  <th><span className="sr-only">{c.view}</span></th>
                </tr>
              </thead>
              <tbody>
                {visible.map((r) => {
                  const buyer = r.current ? readBilling(r.current.buyerSnapshot) : r.evaluation.billing;
                  const seller = r.evaluation.seller;
                  return (
                    <tr key={r.order.id}>
                      <td data-label={c.order}>
                        <div>
                          <strong>{r.order.saleCode || r.order.reference}</strong>
                          <p className={s.muted}>{financeTime(r.order.createdAt, locale)}</p>
                          {r.historical ? <p className={s.muted}>{c.historicalLabel}</p> : null}
                        </div>
                      </td>
                      <td data-label={c.seller}>
                        <div>
                          {seller ? (locale === "vi" ? seller.legalNameVi : seller.legalNameEn || seller.legalNameVi) : c.unknownSeller}
                        </div>
                      </td>
                      <td data-label={c.buyer}>
                        <div>
                          {t.billing[buyer.type]}
                          {buyer.type !== "retail" ? (
                            <p className={s.muted}>{buyer.name}{buyer.taxId ? ` · ${buyer.taxId}` : ""}</p>
                          ) : null}
                        </div>
                      </td>
                      <td data-label={c.amount}><div>{formatVnd(r.order.deliveryTotal, locale)}</div></td>
                      <td data-label={c.tax}>
                        <div>{r.taxTotal === null ? <span className={s.muted}>{c.taxUnknown}</span> : formatVnd(r.taxTotal, locale)}</div>
                      </td>
                      <td data-label={c.invoice}>
                        <div>
                          <span className={`${s.badge} ${r.evaluation.status === "issued" ? s.good : r.evaluation.status === "failed" ? s.bad : ""}`}>
                            {invoiceStatusLabel(r.evaluation.status, t)}
                          </span>
                          {r.current?.invoiceNumber ? (
                            <p className={s.muted}>
                              {r.current.invoiceSeries} / {r.current.invoiceNumber}
                              <br />
                              {financeTime(r.current.issuedAt, locale)}
                            </p>
                          ) : null}
                          {r.official.filter((i) => i.lastError || i.needsReview).map((i) => (
                            <p key={i.id} className={s.error}>
                              {i.needsReview ? `${c.needsReview}: ${invoiceMessage(i.reviewReason, t)}` : ""}
                              {i.lastError ? ` ${invoiceMessage(i.lastError, t)}` : ""}
                            </p>
                          ))}
                          {r.payments.exceptions ? <p className={s.error}>{c.paymentExceptions}</p> : null}
                          {r.payments.legacyRefund ? <p className={s.error}>{c.legacyRefund}</p> : null}
                          {r.payments.sellerMismatch ? <p className={s.error}>{c.sellerMismatch}</p> : null}
                        </div>
                      </td>
                      <td data-label={c.view}>
                        <div className={s.actions}>
                          <Link className="admin-btn secondary" href={`/admin/invoices/${r.order.id}`}>{c.view}</Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p>{c.empty}</p>}
        </div>

        {pages > 1 ? (
          <div className={s.between}>
            {page > 1 ? <Link className="admin-btn secondary" href={`/admin/invoices?${registryQuery(filters, { page: String(page - 1) })}`}>{c.previous}</Link> : <span />}
            <span>{page} / {pages}</span>
            {page < pages ? <Link className="admin-btn secondary" href={`/admin/invoices?${registryQuery(filters, { page: String(page + 1) })}`}>{c.next}</Link> : <span />}
          </div>
        ) : null}
      </div>
    </AdminShell>
  );
}
