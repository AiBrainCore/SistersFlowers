import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { setAdminCityViewAction } from "@/app/admin/city-context-actions";
import { DashboardCharts } from "@/components/admin/dashboard-charts";
import { OrderProductionAlertsPanel } from "@/components/admin/order-production-alerts-panel";
import { formatVnd } from "@/data/products";
import { getStaffSession, requireStaff } from "@/lib/admin-auth";
import {
  loadDashboardStats,
  resolveDashCity,
  resolveDashRange,
  type DashCity,
  type DashRange,
} from "@/lib/admin-dashboard-stats";
import { getAdminT } from "@/lib/admin-locale";
import { loadFloristWorkDashboard } from "@/lib/florist-work-dashboard";
import { listOpsAlerts } from "@/lib/payments/alerts";
import {
  canAccessSection,
  canSeeFinancialDashboard,
  customerWhereForCityScope,
  orderWhereForCityScope,
  roleAtLeast,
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
  q.set("city", opts.city);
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
  const currentStaff = await getStaffSession();
  if (currentStaff?.role === "accountant") redirect("/admin/invoices");
  const staff = await requireStaff({ minRole: "viewer" });
  const q = await searchParams;
  const { locale, t } = await getAdminT();
  const showFinance = canSeeFinancialDashboard(staff.role);
  const canOps = roleAtLeast(staff.role, "florist");

  const { readAdminCityView } = await import("@/lib/admin-city-context");
  const cityView = await readAdminCityView(staff.cityScope);
  const city = resolveDashCity(q.city || cityView, staff.cityScope);
  const cityLabel =
    staff.cityScope === "dalat"
      ? t.nav.cityDaLat
      : staff.cityScope === "danang"
        ? t.nav.cityDaNang
        : city === "dalat"
          ? t.nav.cityDaLat
          : city === "danang"
            ? t.nav.cityDaNang
            : t.dashboard.cityAll;

  // —— Florist / viewer: operational work board only (no financial queries) ——
  if (!showFinance) {
    const { stats, productionAlerts, opsAlerts } =
      await loadFloristWorkDashboard({
        cityScope: staff.cityScope,
        role: staff.role,
        cityLabel,
      });

    return (
      <AdminShell title={t.dashboard.workTitle} section="dashboard">
        {q.denied ? (
          <p className="admin-banner-err">{t.staff.denied}</p>
        ) : null}

        <p className="admin-dash-work-scope">
          {stats.cityLabel} · {t.dashboard.workTitle}
        </p>

        <div className="admin-dash-grid admin-dash-kpis">
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.orders.statusWaiting}</p>
            <p className="admin-dash-value">{stats.counts.waiting}</p>
          </div>
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.orders.statusMaking}</p>
            <p className="admin-dash-value">{stats.counts.making}</p>
          </div>
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.orders.statusReady}</p>
            <p className="admin-dash-value">{stats.counts.ready}</p>
          </div>
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.dashboard.deliveredToday}</p>
            <p className="admin-dash-value">{stats.counts.doneToday}</p>
          </div>
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.dashboard.urgentOrders}</p>
            <p className="admin-dash-value">{stats.counts.urgent}</p>
          </div>
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.dashboard.earlyTomorrow}</p>
            <p className="admin-dash-value">{stats.earlyTomorrow}</p>
          </div>
        </div>

        <OrderProductionAlertsPanel
          alerts={productionAlerts}
          locale={locale}
          canOps={canOps}
          labels={{
            title: t.orders.alertsTitle,
            enableSound: t.orders.alertsEnableSound,
            soundOn: t.orders.alertsSoundOn,
            muteSound: t.orders.alertsMuteSound,
            mutedUntil: t.orders.alertsMutedUntil,
            openOrder: t.orders.alertsOpenOrder,
            startMaking: t.orders.alertsStartMaking,
            markReady: t.orders.alertsMarkReady,
            mute30: t.orders.alertsMute30,
            reminder: t.orders.alertReminder,
            urgent: t.orders.alertUrgent,
            critical: t.orders.alertCritical,
            empty: t.orders.alertsEmptyMuted,
            soundHint: t.orders.alertsSoundHint,
            deliver: t.orders.alertsDeliver,
            timeLeft: t.orders.alertsTimeLeft,
            timeOverdue: t.orders.alertsTimeOverdue,
            tomorrow: t.orders.dayTomorrow,
          }}
        />

        {opsAlerts.length > 0 ? (
          <div className="admin-card admin-dash-alerts">
            <h2>{t.orders.alerts}</h2>
            <ul>
              {opsAlerts.map((a) => (
                <li key={a.id}>
                  <strong
                    style={{
                      color: a.severity === "high" ? "#c24712" : undefined,
                    }}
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

        <div className="admin-card">
          <div className="admin-dash-work-head">
            <h2>{t.dashboard.todayWorkPlan}</h2>
            <Link href="/admin/orders" className="admin-btn secondary admin-btn-sm">
              {t.orders.title}
            </Link>
          </div>
          {stats.workOrders.length === 0 ? (
            <p style={{ margin: 0, opacity: 0.7 }}>{t.dashboard.noWorkOrders}</p>
          ) : (
            <ul className="admin-dash-work-list">
              {stats.workOrders.map((o) => (
                <li key={o.id}>
                  <Link href={`/admin/orders/${o.id}`} prefetch={false}>
                    <strong>{o.code}</strong>
                  </Link>
                  <span className={`admin-order-badge stage-${o.stage}`}>
                    {o.stage}
                  </span>
                  <span>
                    {o.deliveryTime || "—"}
                    {o.deliveryDate ? ` · ${o.deliveryDate}` : ""}
                  </span>
                  <span>{o.itemSummary}</span>
                  <span>{o.customerName}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </AdminShell>
    );
  }

  // —— Manager / owner: financial + operational dashboard ——
  const resolved = resolveDashRange({
    range: q.range,
    from: q.from,
    to: q.to,
  });

  const cityWhere =
    city === "all"
      ? orderWhereForCityScope(staff.cityScope)
      : orderWhereForCityScope(city);
  const customerWhere = customerWhereForCityScope(
    city === "all" ? staff.cityScope : city,
  );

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
    canAccessSection(staff.role, "products")
      ? prisma.product.count()
      : Promise.resolve(0),
    prisma.order.count({ where: cityWhere }),
    prisma.customer.count({ where: customerWhere }),
    canAccessSection(staff.role, "inquiries")
      ? prisma.inquiry.count({
          where:
            city === "all"
              ? staff.cityScope === "both"
                ? {}
                : { citySlug: staff.cityScope }
              : { citySlug: city },
        })
      : Promise.resolve(0),
    canAccessSection(staff.role, "vouchers")
      ? prisma.orderItem.count({
          where: {
            voucherCode: { not: null },
            voucherStatus: "issued",
            order: cityWhere,
          },
        })
      : Promise.resolve(0),
    listOpsAlerts({
      limit: 12,
      cityScope: staff.cityScope === "both" && city !== "all" ? city : staff.cityScope,
      role: staff.role,
    }),
  ]);

  const canSwitchCity = staff.cityScope === "both";
  const rangeChips: { id: DashRange; label: string }[] = [
    { id: "day", label: t.dashboard.rangeDay },
    { id: "week", label: t.dashboard.rangeWeek },
    { id: "month", label: t.dashboard.rangeMonth },
    { id: "year12", label: t.dashboard.rangeYear },
    { id: "all", label: t.dashboard.rangeAll },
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
    <AdminShell title={t.dashboard.title} section="dashboard" hideCityBar>
      {q.denied ? (
        <p className="admin-banner-err">{t.staff.denied}</p>
      ) : null}

      <div className="admin-dash-filters">
        <div className="admin-studio-status-filters admin-dash-cities">
          {cityChips.map((chip) =>
            canSwitchCity ? (
              <form key={chip.id} action={setAdminCityViewAction}>
                <input type="hidden" name="city" value={chip.id} />
                <input
                  type="hidden"
                  name="next"
                  value={hrefFor({
                    range: resolved.range,
                    city: chip.id,
                    from: resolved.fromYmd,
                    to: resolved.toYmd,
                  })}
                />
                <button
                  type="submit"
                  className={
                    city === chip.id
                      ? "admin-studio-status-chip on"
                      : "admin-studio-status-chip"
                  }
                  aria-pressed={city === chip.id}
                >
                  {chip.label}
                </button>
              </form>
            ) : (
              <span key={chip.id} className="admin-studio-status-chip on">
                {chip.label}
              </span>
            ),
          )}
        </div>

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
            <input type="hidden" name="city" value={city} />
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

      </div>

      <div className="admin-dash-grid admin-dash-kpis admin-dash-finance-kpis">
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.orderValue}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(stats.revenue, locale)}
          </p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.deliveryFees}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(stats.deliveryFees, locale)}
          </p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.paymentsReceived}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(stats.paymentsReceived, locale)}
          </p>
        </div>
        <div className="admin-card admin-dash-tile">
          <p className="admin-dash-label">{t.dashboard.outstanding}</p>
          <p className="admin-dash-value admin-dash-value-sm">
            {formatVnd(stats.outstanding, locale)}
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
      </div>

      <DashboardCharts
        points={stats.buckets.map((b) => ({
          label: b.label,
          revenue: b.revenue,
          orders: b.orders,
          items: b.items,
          danang: b.danang,
          dalat: b.dalat,
          danangRevenue: b.danangRevenue,
          dalatRevenue: b.dalatRevenue,
        }))}
        city={city}
        showCityMix={canSwitchCity && city === "all"}
        labels={{
          revenue: t.dashboard.chartOrderValue,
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

      <div className="admin-dash-grid admin-dash-shortcuts">
        {canAccessSection(staff.role, "products") ? (
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.dashboard.products}</p>
            <p className="admin-dash-value">{products}</p>
            <p className="admin-dash-hint">{t.dashboard.productsSharedHint}</p>
            <Link
              href="/admin/products"
              className="admin-btn secondary admin-btn-sm"
            >
              {t.common.manage}
            </Link>
          </div>
        ) : null}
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
          <Link
            href="/admin/customers"
            className="admin-btn secondary admin-btn-sm"
          >
            {t.common.manage}
          </Link>
        </div>
        {canAccessSection(staff.role, "vouchers") ? (
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.dashboard.openVouchers}</p>
            <p className="admin-dash-value">{vouchersOpen}</p>
            <Link
              href="/admin/vouchers"
              className="admin-btn secondary admin-btn-sm"
            >
              {t.nav.vouchers}
            </Link>
          </div>
        ) : null}
        {canAccessSection(staff.role, "inquiries") ? (
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.dashboard.inquiries}</p>
            <p className="admin-dash-value">{inquiries}</p>
            <Link
              href="/admin/inquiries"
              className="admin-btn secondary admin-btn-sm"
            >
              {t.common.view}
            </Link>
          </div>
        ) : null}
        {canAccessSection(staff.role, "reports") ? (
          <div className="admin-card admin-dash-tile">
            <p className="admin-dash-label">{t.orders.reports}</p>
            <p className="admin-dash-value admin-dash-value-sm">CSV</p>
            <Link
              href="/admin/reports"
              className="admin-btn secondary admin-btn-sm"
            >
              {t.common.view}
            </Link>
          </div>
        ) : null}
      </div>
    </AdminShell>
  );
}
