import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { deleteCustomerAction } from "@/app/admin/actions";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import { readAdminCityView } from "@/lib/admin-city-context";
import { canManageCustomers, customerViewScope, parseCustomerPage, CUSTOMER_PAGE_SIZE } from "@/lib/customer-crm";
import { customerWhereForCityScope, orderCitySlug, orderWhereForCityScope } from "@/lib/staff-roles";
import { formatVnd } from "@/data/products";
import { isLocale, localeHtmlLang, localeNativeLabels } from "@/i18n/config";
import { activityStatusLabel } from "@/lib/order-activity";
import s from "../customers.module.css";

function formatWhen(date: Date, locale: string) {
  return date.toLocaleString(isLocale(locale) ? localeHtmlLang[locale] : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="admin-customer-field">
      <div className="admin-customer-field-label">{label}</div>
      <div className="admin-customer-field-value">{value || "—"}</div>
    </div>
  );
}

export default async function AdminCustomerDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    returnQ?: string;
    returnPage?: string;
    returnStaff?: string;
    page?: string;
  }>;
}) {
  const [staff, { id }, sp, { locale, t }] = await Promise.all([
    requireStaff({ minRole: "florist" }),
    params,
    searchParams || Promise.resolve({} as { returnQ?: string; returnPage?: string; returnStaff?: string; page?: string }),
    getAdminT(),
  ]);
  const scope = customerViewScope(staff.cityScope, await readAdminCityView(staff.cityScope));
  const manager = canManageCustomers(staff.role);
  const c = t.customers.crm;
  const customer = await prisma.customer.findFirst({
    where: { AND: [{ id }, customerWhereForCityScope(staff.cityScope)] },
  });
  if (!customer) notFound();

  const where = { AND: [{ customerId: id }, orderWhereForCityScope(scope)] };
  const [count, aggregate] = await Promise.all([
    prisma.order.count({ where }),
    manager
      ? prisma.order.aggregate({
          where: { AND: [where, { status: { notIn: ["cancelled", "expired"] } }] },
          _sum: { deliveryTotal: true },
        })
      : Promise.resolve(null),
  ]);
  const pages = Math.max(1, Math.ceil(count / CUSTOMER_PAGE_SIZE));
  const page = Math.min(parseCustomerPage(typeof sp.page === "string" ? sp.page : undefined), pages);
  const orders = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * CUSTOMER_PAGE_SIZE,
    take: CUSTOMER_PAGE_SIZE,
    select: {
      id: true,
      reference: true,
      saleCode: true,
      source: true,
      status: true,
      address: true,
      phone: true,
      email: true,
      customerName: true,
      deliveryTotal: manager,
      createdAt: true,
      zone: true,
      branch: { select: { city: { select: { slug: true } } } },
    },
  });

  const backParams = new URLSearchParams();
  const returnQ = typeof sp.returnQ === "string" ? sp.returnQ : "";
  if (returnQ) backParams.set("q", returnQ);
  if (typeof sp.returnPage === "string") backParams.set("page", String(parseCustomerPage(sp.returnPage)));
  if (sp.returnStaff === "1") backParams.set("staff", "1");
  const backHref = `/admin/customers${backParams.size ? `?${backParams}` : ""}`;

  function pageHref(next: number) {
    const p = new URLSearchParams();
    if (returnQ) p.set("returnQ", returnQ);
    if (typeof sp.returnPage === "string") p.set("returnPage", String(parseCustomerPage(sp.returnPage)));
    if (sp.returnStaff === "1") p.set("returnStaff", "1");
    p.set("page", String(next));
    return `/admin/customers/${id}?${p}`;
  }

  const providerLabel =
    customer.provider === "guest"
      ? t.customers.providerGuest
      : customer.provider === "email"
        ? t.customers.providerEmail
        : customer.provider === "google"
          ? t.customers.providerGoogle
          : customer.provider === "zalo"
            ? t.customers.providerZalo
            : customer.provider;

  return (
    <AdminShell title={`${t.customers.detailTitle}: ${customer.name || "—"}`} section="customers">
      <div className={s.stack}>
        <div className="admin-customer-detail-top">
          <Link href={backHref} className="admin-btn secondary">{t.common.backToList}</Link>
          {manager ? (
            <details>
              <summary>{t.common.delete}</summary>
              <form action={deleteCustomerAction}>
                <input type="hidden" name="id" value={customer.id} />
                <input type="hidden" name="returnQ" value={returnQ} />
                <p className={s.muted}>{c.deleteConfirm}</p>
                <button type="submit" className="admin-btn secondary">{t.common.delete}</button>
              </form>
            </details>
          ) : null}
        </div>

        <div className="admin-card admin-customer-card">
          <div className="admin-customer-grid">
            <Field label={t.common.name} value={customer.name} />
            <Field label={t.customers.email} value={customer.email} />
            <Field label={t.customers.phone} value={customer.phone} />
            <Field label={c.accountType} value={providerLabel} />
            <Field
              label={t.customers.locale}
              value={isLocale(customer.preferredLocale) ? localeNativeLabels[customer.preferredLocale] : customer.preferredLocale}
            />
            <Field label={t.customers.zaloId} value={customer.zaloId} />
            <Field label={t.customers.joined} value={formatWhen(customer.createdAt, locale)} />
            <Field label={t.customers.updated} value={formatWhen(customer.updatedAt, locale)} />
            <Field
              label={t.customers.verified}
              value={
                customer.emailVerifiedAt
                  ? formatWhen(customer.emailVerifiedAt, locale)
                  : customer.authUserId
                    ? t.customers.unverified
                    : "—"
              }
            />
            <Field label={t.customers.orders} value={String(count)} />
            {manager ? (
              <Field label={c.orderValue} value={<span className={s.value}>{formatVnd(aggregate?._sum.deliveryTotal || 0, locale)}</span>} />
            ) : null}
          </div>
        </div>
        {manager ? <p className={s.muted}>{c.orderValueHint}</p> : null}

        <h2 className="admin-customer-orders-title">{t.customers.linkedOrders}</h2>
        <div className={s.list}>
          {orders.length === 0 ? (
            <p className={s.empty}>{t.customers.noOrders}</p>
          ) : (
            <table className={s.orderTable}>
              <thead>
                <tr>
                  <th>{c.orderNumber}</th>
                  <th>{t.common.status}</th>
                  <th>{t.customers.contact}</th>
                  <th>{c.orderAddress}</th>
                  {manager ? <th>{t.common.price}</th> : null}
                  <th>{c.orderDate}</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const city = orderCitySlug(order);
                  return (
                    <tr key={order.id}>
                      <td data-label={c.orderNumber}>
                        <div>
                          <Link className={s.orderLink} href={`/admin/orders/${order.id}`}>
                            {order.saleCode || order.reference}
                          </Link>
                          <p className={s.muted}>{city ? t.staff.cities[city] : c.unknownCity}</p>
                        </div>
                      </td>
                      <td data-label={t.common.status}>
                        {activityStatusLabel(order.status, { source: order.source, locale })}
                      </td>
                      <td data-label={t.customers.contact}>
                        <div>
                          <div>{order.customerName}</div>
                          <div className={s.muted}>{[order.phone !== "—" ? order.phone : "", order.email].filter(Boolean).join(" · ")}</div>
                        </div>
                      </td>
                      <td data-label={c.orderAddress}>{order.address || "—"}</td>
                      {manager ? (
                        <td data-label={t.common.price} className={s.value}>
                          {formatVnd(Number(order.deliveryTotal || 0), locale)}
                        </td>
                      ) : null}
                      <td data-label={c.orderDate}>{formatWhen(order.createdAt, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        {pages > 1 ? (
          <nav className={s.pagination} aria-label={c.pagination}>
            <div>{page > 1 ? <Link className="admin-btn secondary" href={pageHref(page - 1)}>{c.previous}</Link> : null}</div>
            <span className={s.muted}>{c.page.replace("{page}", String(page)).replace("{pages}", String(pages))}</span>
            <div>{page < pages ? <Link className="admin-btn secondary" href={pageHref(page + 1)}>{c.next}</Link> : null}</div>
          </nav>
        ) : null}
      </div>
    </AdminShell>
  );
}
