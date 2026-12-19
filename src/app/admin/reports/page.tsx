import Link from "next/link";
import { requireStaff } from "@/lib/admin-auth";
import { settingsCopy } from "@/lib/product-contact-settings-copy";
import { ProductContactReport } from "@/components/admin/product-contact-report";
import { AdminShell } from "@/app/admin/_shell";
import { formatVnd } from "@/data/products";
import { getAdminT } from "@/lib/admin-locale";
import {
  buildPaymentsReport,
  summarizePaidRevenue,
} from "@/lib/payments/reporting";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; from?: string; to?: string }>;
}) {
  const { locale, t } = await getAdminT();
  const staff = await requireStaff();
  const q = await searchParams;
  const cities = await prisma.city.findMany({ orderBy: { sortOrder: "asc" } });
  const from = q.from ? new Date(q.from) : null;
  const to = q.to ? new Date(q.to) : null;
  const rows = await buildPaymentsReport({
    citySlug: q.city || null,
    from: from && !Number.isNaN(from.getTime()) ? from : null,
    to: to && !Number.isNaN(to.getTime()) ? to : null,
  });
  const summary = summarizePaidRevenue(rows);
  const r = t.orders;

  const csvParams = new URLSearchParams();
  if (q.city) csvParams.set("city", q.city);
  if (q.from) csvParams.set("from", q.from);
  if (q.to) csvParams.set("to", q.to);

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
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{r.reportCourierMargin}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(summary.courierCosts, locale)} /{" "}
            {formatVnd(summary.deliveryMargin, locale)}
          </p>
        </div>
      </div>

      <p className="admin-reports-note">{r.reportNote}</p>
      {staff.role === "owner" ? <Link href="/admin/product-contacts">{settingsCopy[locale].link}</Link> : null}
      <ProductContactReport locale={locale} city={q.city} />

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
              <th>{r.reportColCourier}</th>
              <th>{r.reportColMargin}</th>
              <th>{r.reportColTotal}</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="admin-reports-empty">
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
                  <td>{formatVnd(row.courierActualCost, locale)}</td>
                  <td>{formatVnd(row.deliveryMargin, locale)}</td>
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
                <div>
                  <span>{r.reportColCourier}</span>
                  <b>{formatVnd(row.courierActualCost, locale)}</b>
                </div>
                <div>
                  <span>{r.reportColMargin}</span>
                  <b>{formatVnd(row.deliveryMargin, locale)}</b>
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
    </AdminShell>
  );
}
