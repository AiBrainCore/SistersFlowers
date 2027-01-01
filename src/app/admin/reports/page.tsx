import Link from "next/link";
import { requireStaff } from "@/lib/admin-auth";
import { settingsCopy } from "@/lib/product-contact-settings-copy";
import { ProductContactReport } from "@/components/admin/product-contact-report";
import { AdminShell } from "@/app/admin/_shell";
import { formatVnd } from "@/data/products";
import { getAdminT } from "@/lib/admin-locale";
import {
  buildPaymentsReport,
  PAYMENTS_REPORT_PAGE_SIZE,
  reportPageNumber,
  summarizePaymentsReport,
} from "@/lib/payments/reporting";
import { prisma } from "@/lib/db";
import {
  citySlugForAdminView,
  readAdminCityView,
  resolveAdminCityView,
} from "@/lib/admin-city-context";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; from?: string; to?: string; page?: string }>;
}) {
  const { locale, t } = await getAdminT();
  const staff = await requireStaff({ minRole: "manager" });
  const q = await searchParams;
  const cities = await prisma.city.findMany({ orderBy: { sortOrder: "asc" } });
  const from = q.from ? new Date(q.from) : null;
  const to = q.to ? new Date(q.to) : null;
  const view = resolveAdminCityView(
    staff.cityScope,
    q.city || (await readAdminCityView(staff.cityScope)),
  );
  const filter = {
    citySlug: citySlugForAdminView(view),
    from: from && !Number.isNaN(from.getTime()) ? from : null,
    to: to && !Number.isNaN(to.getTime()) ? to : null,
  };
  const requestedPage = reportPageNumber(q.page);
  const summary = await summarizePaymentsReport(filter);
  const pages = Math.max(1, Math.ceil(summary.total / PAYMENTS_REPORT_PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  const rows = await buildPaymentsReport(filter, page);
  const r = t.orders;

  const csvParams = new URLSearchParams();
  if (view !== "all") csvParams.set("city", view);
  else if (staff.cityScope !== "both") csvParams.set("city", staff.cityScope);
  if (q.from) csvParams.set("from", q.from);
  if (q.to) csvParams.set("to", q.to);
  const pageParams = new URLSearchParams(csvParams);
  const pageHref = (nextPage: number) => {
    pageParams.set("page", String(nextPage));
    return `/admin/reports?${pageParams.toString()}`;
  };

  return (
    <AdminShell title={r.reports} section="reports">
      <form method="get" className="admin-reports-toolbar">
        <label className="admin-field admin-reports-field">
          <span>{r.reportCity}</span>
          <select name="city" defaultValue={q.city || ""}>
            <option value="">{r.reportCityAll}</option>
            {cities.map((c) => (
              <option key={c.slug} value={c.slug}>
                {locale === "vi" ? c.nameVi : c.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-field admin-reports-field">
          <span>{r.reportFrom}</span>
          <input type="date" name="from" defaultValue={q.from || ""} />
        </label>
        <label className="admin-field admin-reports-field">
          <span>{r.reportTo}</span>
          <input type="date" name="to" defaultValue={q.to || ""} />
        </label>
        <div className="admin-reports-actions">
          <button type="submit" className="admin-btn admin-btn-sm">
            {r.reportFilter}
          </button>
          <Link
            href={`/api/admin/reports/payments.csv?${csvParams.toString()}`}
            className="admin-btn secondary admin-btn-sm"
          >
            {r.reportExport}
          </Link>
        </div>
      </form>

      <div className="admin-dash-grid admin-reports-kpis">
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{r.reportPaidOrders}</p>
          <p className="admin-dash-value">{summary.orderCount}</p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{r.reportGross}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(summary.gross, locale)}
          </p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{r.reportDeliveryFees}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(summary.deliveryFees, locale)}
          </p>
        </div>
      </div>

      <p className="admin-reports-note">{r.reportNote}</p>
      {staff.role === "owner" ? <Link href="/admin/product-contacts">{settingsCopy[locale].link}</Link> : null}
      <ProductContactReport locale={locale} city={view} />

      {/* Desktop table */}
      <div className="admin-card admin-reports-desktop">
        <table className="admin-table admin-reports-table">
          <thead>
            <tr>
              <th>{r.reportColRef}</th>
              <th>{r.reportColCity}</th>
              <th>{r.reportColPay}</th>
              <th>{r.reportColProducts}</th>
              <th>{r.reportColDelivery}</th>
              <th>{r.reportColTotal}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-reports-empty">
                  {r.reportEmpty}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.reference}>
                  <td>
                    <strong>{row.reference}</strong>
                    <div className="admin-reports-meta">
                      {row.createdAt.slice(0, 10)} · {row.source}
                    </div>
                  </td>
                  <td>
                    {row.city || "—"}
                    {row.branch ? (
                      <div className="admin-reports-meta">{row.branch}</div>
                    ) : null}
                  </td>
                  <td>
                    {row.paymentStatus}
                    {row.paymentMethod ? (
                      <div className="admin-reports-meta">
                        {row.paymentMethod}
                      </div>
                    ) : null}
                  </td>
                  <td>{formatVnd(row.productsRevenue, locale)}</td>
                  <td>{formatVnd(row.deliveryFeeCustomer, locale)}</td>
                  <td>
                    <strong>{formatVnd(row.orderTotal, locale)}</strong>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile compact cards */}
      <div className="admin-reports-mobile">
        {rows.length === 0 ? (
          <p className="admin-reports-empty">{r.reportEmpty}</p>
        ) : (
          rows.map((row) => (
            <article key={row.reference} className="admin-reports-row">
              <div className="admin-reports-row-top">
                <strong>{row.reference}</strong>
                <span className="admin-reports-status">{row.paymentStatus}</span>
              </div>
              <p className="admin-reports-meta">
                {row.createdAt.slice(0, 10)} · {row.source}
                {row.city ? ` · ${row.city}` : ""}
                {row.paymentMethod ? ` · ${row.paymentMethod}` : ""}
              </p>
              <div className="admin-reports-money">
                <div>
                  <span>{r.reportColProducts}</span>
                  <b>{formatVnd(row.productsRevenue, locale)}</b>
                </div>
                <div>
                  <span>{r.reportColDelivery}</span>
                  <b>{formatVnd(row.deliveryFeeCustomer, locale)}</b>
                </div>
                <div className="admin-reports-money-total">
                  <span>{r.reportColTotal}</span>
                  <b>{formatVnd(row.orderTotal, locale)}</b>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
      {pages > 1 ? (
        <nav aria-label={t.customers.crm.pagination} className="admin-reports-actions">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="admin-btn secondary admin-btn-sm">
              {t.customers.crm.previous}
            </Link>
          ) : null}
          <span>{t.customers.crm.page.replace("{page}", String(page)).replace("{pages}", String(pages))}</span>
          {page < pages ? (
            <Link href={pageHref(page + 1)} className="admin-btn secondary admin-btn-sm">
              {t.customers.crm.next}
            </Link>
          ) : null}
        </nav>
      ) : null}
    </AdminShell>
  );
}
