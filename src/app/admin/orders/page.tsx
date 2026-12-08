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
import {
  orderWhereForCityScope,
  roleAtLeast,
  type CityScope,
} from "@/lib/staff-roles";

type CityFilter = "all" | "danang" | "dalat";
type ArchiveFilter = "active" | "deleted";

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

function resolveCityFilter(
  requested: string | undefined,
  staffScope: CityScope,
): CityFilter {
  if (staffScope === "danang" || staffScope === "dalat") return staffScope;
  if (requested === "danang" || requested === "dalat") return requested;
  return "all";
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    paid?: string;
    delivery?: string;
    city?: string;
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
    city: cityRaw,
    view: viewRaw,
    saved,
    denied,
    cancelled,
  } = await searchParams;

  const cityFilter = resolveCityFilter(cityRaw, staff.cityScope);
  const archiveFilter: ArchiveFilter =
    viewRaw === "deleted" || viewRaw === "archived" ? "deleted" : "active";
  const canCancel = roleAtLeast(staff.role, "florist");
  const canSwitchCity = staff.cityScope === "both";

  const cityWhere =
    cityFilter === "all"
      ? orderWhereForCityScope(staff.cityScope)
      : orderWhereForCityScope(cityFilter);

  const orders = await prisma.order.findMany({
    where: {
      ...cityWhere,
      ...(archiveFilter === "deleted"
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

  function listHref(opts: { city?: CityFilter; view?: ArchiveFilter }) {
    const q = new URLSearchParams();
    const city = opts.city ?? cityFilter;
    const view = opts.view ?? archiveFilter;
    if (city !== "all") q.set("city", city);
    if (view === "deleted") q.set("view", "deleted");
    const s = q.toString();
    return s ? `/admin/orders?${s}` : "/admin/orders";
  }

  const cityChips: { id: CityFilter; label: string }[] = canSwitchCity
    ? [
        { id: "all", label: t.orders.cityAll },
        { id: "danang", label: t.nav.cityDaNang },
        { id: "dalat", label: t.nav.cityDaLat },
      ]
    : [
        {
          id: cityFilter,
          label:
            cityFilter === "dalat" ? t.nav.cityDaLat : t.nav.cityDaNang,
        },
      ];

  const archiveChips: { id: ArchiveFilter; label: string }[] = [
    { id: "active", label: t.orders.viewActive },
    { id: "deleted", label: t.orders.viewDeleted },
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
        <Link href="/admin/orders/new" className="admin-btn">
          {t.orders.newOrder}
        </Link>
      </div>

      <div className="admin-studio-status-filters admin-orders-filters">
        {cityChips.map((chip) => (
          <Link
            key={chip.id}
            href={listHref({ city: chip.id })}
            className={
              cityFilter === chip.id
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
            const when = [order.deliveryDate, order.deliveryTime]
              .filter(Boolean)
              .join(" · ");
            const code =
              order.saleCode ||
              order.reference;
            const statusLabel = isStudio
              ? studioStatusLabel(order.status, studioLabels)
              : shopOrderStatusLabel(order.status, loc);
            const tone = orderStatusTone(order.status, order.source);
            const thumb =
              order.items
                .map((item) => item.image || item.media[0]?.url || "")
                .find(Boolean) || "";
            const itemSummary = order.items
              .slice(0, 1)
              .map((item) => `${item.qty}× ${item.name}`)
              .join("");
            const moreItems =
              order.items.length > 1 ? ` +${order.items.length - 1}` : "";

            return (
              <article
                key={order.id}
                className={`admin-card admin-order-row tone-${tone}`}
              >
                <span
                  className={`admin-order-rail tone-${tone}`}
                  aria-hidden="true"
                />

                {thumb ? (
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="admin-order-photo"
                  >
                    <Image
                      src={thumb}
                      alt=""
                      width={88}
                      height={88}
                      className="admin-order-thumb"
                      unoptimized={
                        thumb.startsWith("/studio-orders/") ||
                        thumb.includes("supabase")
                      }
                    />
                  </Link>
                ) : (
                  <div className="admin-order-photo admin-order-photo-empty" />
                )}

                <div className="admin-order-main">
                  <div className="admin-order-top">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="admin-order-code"
                    >
                      {code}
                    </Link>
                    <span className={`admin-order-status tone-${tone}`}>
                      {statusLabel}
                    </span>
                  </div>

                  <p className="admin-order-customer">
                    <strong>{order.customerName}</strong>
                  </p>

                  <p className="admin-order-when">
                    {[when, order.fulfillment === "pickup" ? t.orders.pickupShort : null]
                      .filter(Boolean)
                      .join(" · ") || order.phone}
                  </p>

                  {itemSummary ? (
                    <p className="admin-order-item-text">
                      {itemSummary}
                      {moreItems}
                    </p>
                  ) : null}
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
