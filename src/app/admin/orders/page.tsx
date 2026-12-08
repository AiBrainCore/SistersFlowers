import Image from "next/image";
import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { confirmShopPaymentAction } from "@/app/admin/payments/actions";
import { OrderCancelButton } from "@/components/admin/order-cancel-button";
import { formatVnd } from "@/data/products";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import { orderStatusTone } from "@/lib/order-status-tone";
import { shopOrderStatusLabel } from "@/lib/payments/order-status-labels";
import { orderWhereForCityScope, roleAtLeast } from "@/lib/staff-roles";

type SourceFilter = "all" | "shop" | "studio";
type ArchiveFilter = "active" | "archived";

function studioStatusLabel(
  status: string,
  labels: {
    new: string;
    making: string;
    ready: string;
    delivered: string;
    cancelled: string;
  },
) {
  if (status === "new") return labels.new;
  if (status === "making") return labels.making;
  if (status === "ready") return labels.ready;
  if (status === "delivered") return labels.delivered;
  if (status === "cancelled") return labels.cancelled;
  return status;
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    paid?: string;
    delivery?: string;
    source?: string;
    view?: string;
    saved?: string;
    denied?: string;
    cancelled?: string;
  }>;
}) {
  const staff = await requireStaff({ minRole: "viewer" });
  const { locale, t } = await getAdminT();
  const loc = locale === "en" ? "en" : "vi";
  const {
    paid,
    delivery,
    source: sourceRaw,
    view: viewRaw,
    saved,
    denied,
    cancelled,
  } = await searchParams;

  const sourceFilter: SourceFilter =
    sourceRaw === "shop" || sourceRaw === "studio" ? sourceRaw : "all";
  const archiveFilter: ArchiveFilter =
    viewRaw === "archived" ? "archived" : "active";
  const canCancel = roleAtLeast(staff.role, "florist");

  const cityWhere = orderWhereForCityScope(staff.cityScope);
  const orders = await prisma.order.findMany({
    where: {
      ...cityWhere,
      ...(sourceFilter === "all" ? {} : { source: sourceFilter }),
      ...(archiveFilter === "archived"
        ? { status: "cancelled" }
        : { status: { not: "cancelled" } }),
    },
    include: {
      items: {
        include: { media: { orderBy: { sortOrder: "asc" }, take: 1 } },
      },
      paymentIntents: { orderBy: { createdAt: "desc" }, take: 1 },
      branch: { include: { city: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  function listHref(opts: {
    source?: SourceFilter;
    view?: ArchiveFilter;
  }) {
    const q = new URLSearchParams();
    const source = opts.source ?? sourceFilter;
    const view = opts.view ?? archiveFilter;
    if (source !== "all") q.set("source", source);
    if (view === "archived") q.set("view", "archived");
    const s = q.toString();
    return s ? `/admin/orders?${s}` : "/admin/orders";
  }

  const sourceChips: { id: SourceFilter; label: string }[] = [
    { id: "all", label: t.orders.sourceAll },
    { id: "shop", label: t.orders.sourceWeb },
    { id: "studio", label: t.orders.sourceStudio },
  ];
  const archiveChips: { id: ArchiveFilter; label: string }[] = [
    { id: "active", label: t.orders.viewActive },
    { id: "archived", label: t.orders.viewArchived },
  ];

  const studioLabels = {
    new: t.orders.statusNew,
    making: t.orders.statusMaking,
    ready: t.orders.statusReady,
    delivered: t.orders.statusDelivered,
    cancelled: t.orders.statusCancelled,
  };

  return (
    <AdminShell title={t.orders.title} section="orders">
      {denied ? (
        <p className="admin-banner-err">{t.staff.denied}</p>
      ) : null}
      <div className="admin-orders-toolbar">
        <Link href="/admin/studio-orders" className="admin-btn secondary">
          {t.orders.dayBoard}
        </Link>
        <Link href="/admin/studio-orders/new" className="admin-btn">
          {t.orders.newStudio}
        </Link>
      </div>

      <div className="admin-studio-status-filters admin-orders-filters">
        {sourceChips.map((chip) => (
          <Link
            key={chip.id}
            href={listHref({ source: chip.id })}
            className={
              sourceFilter === chip.id
                ? "admin-studio-status-chip on"
                : "admin-studio-status-chip"
            }
          >
            {chip.label}
          </Link>
        ))}
      </div>

      <div className="admin-studio-status-filters admin-orders-filters">
        {archiveChips.map((chip) => (
          <Link
            key={chip.id}
            href={listHref({ view: chip.id })}
            className={
              archiveFilter === chip.id
                ? "admin-studio-status-chip on"
                : "admin-studio-status-chip"
            }
          >
            {chip.label}
          </Link>
        ))}
      </div>

      {paid || delivery || saved || cancelled ? (
        <p className="admin-orders-flash">
          {cancelled ? t.orders.cancelledFlash : t.common.saved}
        </p>
      ) : null}

      {orders.length === 0 ? (
        <div className="admin-card admin-orders-empty">{t.orders.empty}</div>
      ) : (
        <div className="admin-orders-list">
          {orders.map((order) => {
            const intent = order.paymentIntents[0];
            const isStudio = order.source === "studio";
            const city =
              loc === "vi"
                ? order.branch?.city.nameVi || order.branch?.city.nameEn
                : order.branch?.city.nameEn;
            const when = [order.deliveryDate, order.deliveryTime]
              .filter(Boolean)
              .join(" · ");
            const code = isStudio
              ? order.saleCode || order.reference
              : order.reference;
            const statusLabel = isStudio
              ? studioStatusLabel(order.status, studioLabels)
              : shopOrderStatusLabel(order.status, loc);
            const tone = orderStatusTone(order.status, order.source);
            const thumbs = order.items
              .map(
                (item) =>
                  item.image ||
                  item.media[0]?.url ||
                  "",
              )
              .filter(Boolean)
              .slice(0, 3);
            const itemSummary = order.items
              .slice(0, 2)
              .map((item) => `${item.qty}× ${item.name}`)
              .join(" · ");
            const moreItems =
              order.items.length > 2 ? ` +${order.items.length - 2}` : "";

            return (
              <article
                key={order.id}
                className={`admin-card admin-order-row tone-${tone}`}
              >
                <span
                  className={`admin-order-rail tone-${tone}`}
                  aria-hidden="true"
                />
                <div className="admin-order-main">
                  <div className="admin-order-top">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="admin-order-code"
                    >
                      {code}
                    </Link>
                    <span className="admin-order-chip">
                      {isStudio ? t.orders.sourceStudio : t.orders.sourceWeb}
                    </span>
                    {city ? (
                      <span className="admin-order-meta-soft">{city}</span>
                    ) : null}
                    <span className={`admin-order-status tone-${tone}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <p className="admin-order-customer">
                    <strong>{order.customerName}</strong>
                    <span> · {order.phone}</span>
                  </p>

                  {when ? (
                    <p className="admin-order-when">
                      {when}
                      {order.fulfillment === "pickup"
                        ? ` · ${t.orders.pickupShort}`
                        : ""}
                    </p>
                  ) : null}

                  <div className="admin-order-items-row">
                    {thumbs.length ? (
                      <div className="admin-order-thumbs">
                        {thumbs.map((src) => (
                          <Image
                            key={src}
                            src={src}
                            alt=""
                            width={44}
                            height={44}
                            className="admin-order-thumb"
                            unoptimized={
                              src.startsWith("/studio-orders/") ||
                              src.includes("supabase")
                            }
                          />
                        ))}
                      </div>
                    ) : null}
                    {itemSummary ? (
                      <p className="admin-order-item-text">
                        {itemSummary}
                        {moreItems}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="admin-order-actions">
                  <div className="admin-order-money">
                    <strong className="admin-order-total">
                      {formatVnd(order.deliveryTotal, locale)}
                    </strong>
                    <span className="admin-order-pay">{order.paymentStatus}</span>
                  </div>
                  <div className="admin-order-action-btns">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="admin-btn secondary admin-btn-sm"
                    >
                      {t.orders.open}
                    </Link>
                    <Link
                      href={`/admin/orders/${order.id}/edit`}
                      className="admin-btn secondary admin-btn-sm"
                    >
                      {t.common.edit}
                    </Link>
                    {!isStudio && order.paymentStatus !== "paid" ? (
                      <form action={confirmShopPaymentAction}>
                        <input type="hidden" name="orderId" value={order.id} />
                        {intent ? (
                          <input
                            type="hidden"
                            name="intentId"
                            value={intent.id}
                          />
                        ) : null}
                        <button
                          type="submit"
                          className="admin-btn admin-btn-sm"
                        >
                          {t.orders.confirmPaid}
                        </button>
                      </form>
                    ) : null}
                    {canCancel && order.status !== "cancelled" ? (
                      <OrderCancelButton
                        orderId={order.id}
                        label={t.orders.cancel}
                        confirmLabel={t.orders.cancelConfirm}
                      />
                    ) : null}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </AdminShell>
  );
}
