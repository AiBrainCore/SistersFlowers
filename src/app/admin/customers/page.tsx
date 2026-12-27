import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { readAdminCityView } from "@/lib/admin-city-context";
import { canManageCustomers, customerViewScope, loadCustomerRegistry } from "@/lib/customer-crm";
import { orderCitySlug } from "@/lib/staff-roles";
import { supabaseConfigured } from "@/lib/supabase/env";
import { formatVnd } from "@/data/products";
import { localeHtmlLang, isLocale } from "@/i18n/config";
import { activityStatusLabel } from "@/lib/order-activity";
import { CustomerLinkForm } from "@/components/admin/customer-link-form";
import { linkCustomerOrderAction } from "./actions";
import s from "./customers.module.css";

type Params = {
  q?: string;
  deleted?: string;
  view?: string;
  page?: string;
  staff?: string;
  linked?: string;
  error?: string;
};

function formatWhen(date: Date, locale: string) {
  return date.toLocaleString(isLocale(locale) ? localeHtmlLang[locale] : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export default async function AdminCustomersPage({
  searchParams,
}: {
  searchParams?: Promise<Params>;
}) {
  const [staff, { locale, t }, raw] = await Promise.all([
    requireStaff({ minRole: "florist" }),
    getAdminT(),
    searchParams || Promise.resolve({} as Params),
  ]);
  const params = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => typeof value === "string"),
  ) as Params;
  const scope = customerViewScope(staff.cityScope, await readAdminCityView(staff.cityScope));
  const data = await loadCustomerRegistry(staff, scope, params);
  const c = t.customers.crm;
  const manager = canManageCustomers(staff.role);

  function href(changes: Record<string, string | number | undefined> = {}) {
    const values: Record<string, string | number | undefined> = {
      view: data.view === "customers" ? undefined : data.view,
      q: data.q || undefined,
      staff: data.includeStaff ? "1" : undefined,
      ...changes,
    };
    const p = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined && value !== "") p.set(key, String(value));
    }
    return `/admin/customers${p.size ? `?${p.toString()}` : ""}`;
  }

  const tabs = [
    { key: "customers", label: c.profiles, count: data.customerCount },
    { key: "unlinked", label: c.unlinked, count: data.unlinkedCount },
    ...(manager ? [{ key: "suggested", label: c.suggested, count: data.suggestedCount }] : []),
  ];
  const error =
    params.error && params.error in c
      ? c[params.error as keyof typeof c]
      : params.error
        ? c.genericError
        : null;

  return (
    <AdminShell title={t.customers.title} section="customers">
      <div className={s.stack}>
        {!supabaseConfigured() ? (
          <p className="admin-customers-auth-off">{t.customers.authOff}</p>
        ) : null}
        {params.deleted ? <p className="admin-banner-ok" role="status">{t.customers.deleted}</p> : null}
        {params.linked ? (
          <p className="admin-banner-ok" role="status">
            {c.linkedSuccess}{" "}
            <Link href={`/admin/customers/${encodeURIComponent(params.linked)}`}>{t.customers.open}</Link>
          </p>
        ) : null}
        {error ? <p className="admin-banner-err" role="alert">{error}</p> : null}

        <div className={s.summary}>
          <Link className={s.stat} href="/admin/customers">
            <span>{c.profiles}</span><strong>{data.customerCount}</strong>
          </Link>
          <div className={s.stat}>
            <span>{c.totalOrders}</span><strong>{data.orderCount}</strong>
          </div>
          <div className={s.stat}>
            <span>{c.linkedOrdersCount}</span><strong>{data.orderCount - data.unlinkedCount}</strong>
          </div>
          <Link className={s.stat} href="/admin/customers?view=unlinked">
            <span>{c.unlinked}</span><strong>{data.unlinkedCount}</strong>
          </Link>
        </div>

        <nav className={s.tabs} aria-label={t.customers.title}>
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={href({ view: tab.key === "customers" ? undefined : tab.key, q: undefined, page: undefined })}
              aria-current={data.view === tab.key ? "page" : undefined}
            >
              {tab.label} ({tab.count})
            </Link>
          ))}
        </nav>

        {data.view === "unlinked" ? <p className={s.muted}>{c.unlinkedHint}</p> : null}
        {data.view === "suggested" ? <p className={s.muted}>{c.suggestedHint}</p> : null}

        <div className={s.toolbar}>
          <form method="get" action="/admin/customers" className={s.filters}>
            {data.view !== "customers" ? <input type="hidden" name="view" value={data.view} /> : null}
            <input
              type="search"
              name="q"
              defaultValue={data.q}
              placeholder={t.customers.searchPlaceholder}
              className={s.search}
              aria-label={t.customers.search}
              autoComplete="off"
              maxLength={120}
            />
            <button type="submit" className="admin-btn secondary">{t.customers.search}</button>
            {data.q ? (
              <Link href={href({ q: undefined })} className="admin-btn secondary">
                {t.customers.clearSearch}
              </Link>
            ) : null}
            {data.view === "customers" && (data.hiddenStaffCount > 0 || data.includeStaff) ? (
              <label className={s.check}>
                <input type="checkbox" name="staff" value="1" defaultChecked={data.includeStaff} />
                {c.includeStaff}
              </label>
            ) : null}
          </form>
          <span className={s.muted}>
            {t.customers.count
              .replace("{shown}", String(data.view === "customers" ? data.customers.length : data.orders.length))
              .replace("{total}", String(data.total))}
          </span>
        </div>

        {data.view === "customers" ? (
          <>
            {data.hiddenStaffCount > 0 && !data.includeStaff ? (
              <p className={s.muted}>{c.hiddenStaff.replace("{count}", String(data.hiddenStaffCount))}</p>
            ) : null}
            <div className={`${s.list} ${manager ? s.withFinance : ""}`}>
              <div className={s.header}>
                <div>{t.common.name} · {t.customers.contact}</div>
                <div>{t.customers.orders}{manager ? ` · ${c.orderValue}` : ""} · {t.customers.lastOrder}</div>
                <div />
              </div>
              {data.customers.length === 0 ? (
                <p className={s.empty}>
                  {data.customerCount === 0 ? t.customers.empty : t.customers.emptyFilter}
                </p>
              ) : (
                data.customers.map((customer, index) => {
                  const detail = new URLSearchParams();
                  if (data.q) detail.set("returnQ", data.q);
                  if (data.page > 1) detail.set("returnPage", String(data.page));
                  if (data.includeStaff) detail.set("returnStaff", "1");
                  return (
                    <div className={s.customerRow} key={customer.id}>
                      <span className={s.customerNumber}>{data.skip + index + 1}</span>
                      <div className={s.customerMain}>
                        <strong>{customer.name || "—"}</strong>
                        <p className={s.muted}>
                          {[customer.phone, customer.email].filter(Boolean).join(" · ") || "—"}
                        </p>
                        <p className={s.muted}>
                          {c.accountType}:{" "}
                          {customer.authUserId
                            ? c.registered
                            : customer.provider === "guest"
                              ? t.customers.providerGuest
                              : customer.provider === "email"
                                ? t.customers.providerEmail
                                : customer.provider === "google"
                                  ? t.customers.providerGoogle
                                  : customer.provider === "zalo"
                                    ? t.customers.providerZalo
                                    : customer.provider}
                        </p>
                      </div>
                      <div className={s.customerMeta}>
                        <div>
                          <span className={s.mobileLabel}>{t.customers.orders}</span>
                          <strong>{customer._count.orders}</strong>
                        </div>
                        {manager ? (
                          <div>
                            <span className={s.mobileLabel}>{c.orderValue}</span>
                            <span className={s.value}>{formatVnd(customer.orderValue || 0, locale)}</span>
                          </div>
                        ) : null}
                        <div>
                          <span className={s.mobileLabel}>{t.customers.lastOrder}</span>
                          {customer.orders[0] ? formatWhen(customer.orders[0].createdAt, locale) : "—"}
                        </div>
                      </div>
                      <div className={s.actions}>
                        <Link
                          href={`/admin/customers/${customer.id}${detail.size ? `?${detail}` : ""}`}
                          className="admin-btn secondary"
                        >
                          {t.customers.open}
                        </Link>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            {manager ? <p className={s.muted}>{c.orderValueHint}</p> : null}
          </>
        ) : (
          <div className={s.list}>
            {data.orders.length === 0 ? <p className={s.empty}>{c.noUnlinked}</p> : null}
            {data.orders.map((order) => {
              const city = orderCitySlug(order);
              return (
                <article className={s.orderRow} key={order.id}>
                  <div className={s.orderTop}>
                    <div>
                      <strong>{order.customerName || "—"}</strong>
                      <p className={s.muted}>
                        {[order.phone !== "—" ? order.phone : "", order.email].filter(Boolean).join(" · ") || "—"}
                      </p>
                      <p className={s.muted}>
                        {city ? t.staff.cities[city] : c.unknownCity} · {formatWhen(order.createdAt, locale)} ·{" "}
                        {activityStatusLabel(order.status, { source: order.source, locale })}
                      </p>
                    </div>
                    <div className={s.actions}>
                      {manager && order.deliveryTotal !== null ? (
                        <span className={s.value}>{formatVnd(order.deliveryTotal, locale)}</span>
                      ) : null}
                      <Link className={s.orderLink} href={`/admin/orders/${order.id}`}>
                        {order.saleCode || order.reference}
                      </Link>
                    </div>
                  </div>
                  {order.suggestion && order.suggestedCustomer ? (
                    <div className={s.suggestion}>
                      <div>
                        <Link href={`/admin/customers/${order.suggestedCustomer.id}`}>
                          <strong>{order.suggestedCustomer.name || "—"}</strong>
                        </Link>
                        <p className={s.muted}>
                          {[order.suggestedCustomer.phone, order.suggestedCustomer.email].filter(Boolean).join(" · ")}
                        </p>
                        <p className={s.muted}>
                          {order.suggestion.basis === "both"
                            ? c.matchBoth
                            : order.suggestion.basis === "email"
                              ? c.matchEmail
                              : c.matchPhone}
                        </p>
                        {order.suggestedCustomer.authUserId ? <p className={s.muted}>{c.accountNotice}</p> : null}
                      </div>
                      <form action={linkCustomerOrderAction}>
                        <input type="hidden" name="orderId" value={order.id} />
                        <input type="hidden" name="mode" value="suggested" />
                        <input type="hidden" name="customerId" value={order.suggestedCustomer.id} />
                        <input type="hidden" name="view" value={data.view} />
                        <input type="hidden" name="q" value={data.q} />
                        <input type="hidden" name="page" value={data.page} />
                        <button type="submit" className="admin-btn">{c.confirmLink}</button>
                      </form>
                    </div>
                  ) : null}
                  {order.conflict ? <p className={s.muted}>{c.conflict}</p> : null}
                  {manager ? (
                    <CustomerLinkForm
                      order={{
                        id: order.id,
                        customerName: order.customerName,
                        phone: order.phone,
                        email: order.email,
                      }}
                      copy={c}
                      labels={{ name: t.common.name, phone: t.customers.phone, email: t.customers.email }}
                      returnState={{ view: data.view, q: data.q, page: data.page }}
                    />
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {data.pages > 1 ? (
          <nav className={s.pagination} aria-label={c.pagination}>
            <div>
              {data.page > 1 ? (
                <Link className="admin-btn secondary" href={href({ page: data.page - 1 })}>{c.previous}</Link>
              ) : null}
            </div>
            <span className={s.muted}>
              {c.page.replace("{page}", String(data.page)).replace("{pages}", String(data.pages))}
            </span>
            <div>
              {data.page < data.pages ? (
                <Link className="admin-btn secondary" href={href({ page: data.page + 1 })}>{c.next}</Link>
              ) : null}
            </div>
          </nav>
        ) : null}
      </div>
    </AdminShell>
  );
}
