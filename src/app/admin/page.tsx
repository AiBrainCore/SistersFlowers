import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { DashboardCharts } from "@/components/admin/dashboard-charts";
import { formatVnd } from "@/data/products";
import { requireStaff } from "@/lib/admin-auth";
import {
  loadDashboardStats,
  resolveDashCity,
  resolveDashRange,
  type DashCity,
  type DashRange,
} from "@/lib/admin-dashboard-stats";
import { getAdminT } from "@/lib/admin-locale";
import { listOpsAlerts } from "@/lib/payments/alerts";
import {
  inquiryWhereForCityScope,
  orderWhereForCityScope,
} from "@/lib/staff-roles";
import { prisma } from "@/lib/db";

function hrefFor(opts: {
  range: DashRange;
  city: DashCity;
  from?: string;
  to?: string;
}) {
  const q = new URLSearchParams();
  q.set("range", opts.range);
  if (opts.city !== "all") q.set("city", opts.city);
  if (opts.range === "custom") {
    if (opts.from) q.set("from", opts.from);
    if (opts.to) q.set("to", opts.to);
  }
  const s = q.toString();
  return s ? `/admin?${s}` : "/admin";
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{
    denied?: string;
    range?: string;
    city?: string;
    from?: string;
    to?: string;
  }>;
}) {
  const staff = await requireStaff({ minRole: "viewer" });
  const q = await searchParams;
  const { locale, t } = await getAdminT();

  const city = resolveDashCity(q.city, staff.cityScope);
  const resolved = resolveDashRange({
    range: q.range,
    from: q.from,
    to: q.to,
  });

  const inquiryWhere = inquiryWhereForCityScope(staff.cityScope);
  const cityWhere =
    city === "all"
      ? orderWhereForCityScope(staff.cityScope)
      : orderWhereForCityScope(city);

  const [
    stats,
    products,
    ordersTotal,
    customers,
    inquiries,
    vouchersOpen,
    alerts,
  ] = await Promise.all([
    loadDashboardStats({
      staffScope: staff.cityScope,
      city,
      range: resolved.range,
      from: resolved.from,
      to: resolved.to,
      fromYmd: resolved.fromYmd,
      toYmd: resolved.toYmd,
      locale,
    }),
    prisma.product.count(),
    prisma.order.count({ where: cityWhere }),
    prisma.customer.count(),
    prisma.inquiry.count({ where: inquiryWhere }),
    prisma.orderItem.count({
      where: { voucherCode: { not: null }, voucherStatus: "issued" },
    }),
    listOpsAlerts(12),
  ]);

  const canSwitchCity = staff.cityScope === "both";
  const rangeChips: { id: DashRange; label: string }[] = [
    { id: "day", label: t.dashboard.rangeDay },
    { id: "week", label: t.dashboard.rangeWeek },
    { id: "month", label: t.dashboard.rangeMonth },
    { id: "year12", label: t.dashboard.rangeYear },
    { id: "custom", label: t.dashboard.rangeCustom },
  ];
  const cityChips: { id: DashCity; label: string }[] = canSwitchCity
    ? [
        { id: "all", label: t.dashboard.cityAll },
        { id: "danang", label: t.nav.cityDaNang },
        { id: "dalat", label: t.nav.cityDaLat },
      ]
    : [
        {
          id: city,
          label: city === "dalat" ? t.nav.cityDaLat : t.nav.cityDaNang,
        },
      ];

  return (
    <AdminShell title={t.dashboard.title} section="dashboard">
      {q.denied ? (
        <p className="admin-banner-err">{t.staff.denied}</p>
      ) : null}

      <div className="admin-dash-filters">
        <div className="admin-dash-range" role="tablist">
          {rangeChips.map((chip) => (
            <Link
              key={chip.id}
              href={hrefFor({
                range: chip.id,
                city,
                from: resolved.fromYmd,
                to: resolved.toYmd,
              })}
              className={
                resolved.range === chip.id
                  ? "admin-dash-range-chip on"
                  : "admin-dash-range-chip"
              }
              role="tab"
              aria-selected={resolved.range === chip.id}
            >
              {chip.label}
            </Link>
          ))}
        </div>

        {resolved.range === "custom" ? (
          <form method="get" className="admin-dash-custom">
            <input type="hidden" name="range" value="custom" />
            {city !== "all" ? (
              <input type="hidden" name="city" value={city} />
            ) : null}
            <label className="admin-field">
              <span>{t.dashboard.from}</span>
              <input
                type="date"
                name="from"
                defaultValue={resolved.fromYmd}
                required
              />
            </label>
            <label className="admin-field">
              <span>{t.dashboard.to}</span>
              <input
                type="date"
                name="to"
                defaultValue={resolved.toYmd}
                required
              />
            </label>
            <button type="submit" className="admin-btn admin-btn-sm">
              {t.dashboard.apply}
            </button>
          </form>
        ) : null}

        <div className="admin-studio-status-filters">
          {cityChips.map((chip) => (
            <Link
              key={chip.id}
              href={hrefFor({
                range: resolved.range,
                city: chip.id,
                from: resolved.fromYmd,
                to: resolved.toYmd,
              })}
              className={
                city === chip.id
                  ? "admin-studio-status-chip on"
                  : "admin-studio-status-chip"
              }
            >
              {chip.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="admin-dash-grid admin-dash-kpis">
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.revenue}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(stats.revenue, locale)}
          </p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.ordersInRange}</p>
          <p className="admin-dash-value">{stats.orderCount}</p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.itemsSold}</p>
          <p className="admin-dash-value">{stats.itemQty}</p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.avgTicket}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(stats.avgTicket, locale)}
          </p>
        </div>
        {canSwitchCity && city === "all" ? (
          <>
            <div className="admin-card admin-dash-tile">
              <p className="admin-dash-label">{t.nav.cityDaNang}</p>
              <p className="admin-dash-value">{stats.danangCount}</p>
            </div>
            <div className="admin-card admin-dash-tile">
              <p className="admin-dash-label">{t.nav.cityDaLat}</p>
              <p className="admin-dash-value">{stats.dalatCount}</p>
            </div>
          </>
        ) : null}
      </div>

      <DashboardCharts
        points={stats.buckets.map((b) => ({
          label: b.label,
          revenue: b.revenue,
          orders: b.orders,
          items: b.items,
          danang: b.danang,
          dalat: b.dalat,
        }))}
        showCityMix={canSwitchCity && city === "all"}
        labels={{
          revenue: t.dashboard.chartRevenue,
          orders: t.dashboard.chartOrders,
          cityMix: t.dashboard.chartCity,
          danang: t.nav.cityDaNang,
          dalat: t.nav.cityDaLat,
        }}
      />

      {alerts.length > 0 ? (
        <div className="admin-card admin-dash-alerts">
          <h2>{t.orders.alerts}</h2>
          <ul>
            {alerts.map((a) => (
              <li key={a.id}>
                <strong
                  style={{ color: a.severity === "high" ? "#c24712" : undefined }}
                >
                  {locale === "vi" ? a.messageVi : a.messageEn}
                </strong>{" "}
                {a.orderId ? (
                  <Link href={`/admin/orders/${a.orderId}`}>{a.reference}</Link>
                ) : (
                  <span>{a.reference}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="admin-dash-grid">
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.products}</p>
          <p className="admin-dash-value">{products}</p>
          <Link href="/admin/products" className="admin-btn secondary admin-btn-sm">
            {t.common.manage}
          </Link>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.orders}</p>
          <p className="admin-dash-value">{ordersTotal}</p>
          <Link href="/admin/orders" className="admin-btn secondary admin-btn-sm">
            {t.common.view}
          </Link>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.customers}</p>
          <p className="admin-dash-value">{customers}</p>
          <Link href="/admin/customers" className="admin-btn secondary admin-btn-sm">
            {t.common.manage}
          </Link>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.openVouchers}</p>
          <p className="admin-dash-value">{vouchersOpen}</p>
          <Link href="/admin/vouchers" className="admin-btn secondary admin-btn-sm">
            {t.nav.vouchers}
          </Link>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.inquiries}</p>
          <p className="admin-dash-value">{inquiries}</p>
          <Link href="/admin/inquiries" className="admin-btn secondary admin-btn-sm">
            {t.common.view}
          </Link>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.orders.reports}</p>
          <p className="admin-dash-value admin-dash-value-sm">CSV</p>
          <Link href="/admin/reports" className="admin-btn secondary admin-btn-sm">
            {t.common.view}
          </Link>
        </div>
      </div>
    </AdminShell>
  );
}
