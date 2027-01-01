import Image from "next/image";
import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { setStudioOrderStatusAction } from "@/app/admin/actions";
import { updateShopOrderStatusAction } from "@/app/admin/payments/actions";
import { OrderBoardProgress } from "@/components/admin/order-board-progress";
import { OrderCancelButton } from "@/components/admin/order-cancel-button";
import { OrderCardStatus } from "@/components/admin/order-card-status";
import { OrderDayNav } from "@/components/admin/order-day-nav";
import { OrderProductionAlertsPanel } from "@/components/admin/order-production-alerts-panel";
import { formatVnd } from "@/data/products";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import {
  BOARD_STAGES,
  boardDoneLabel,
  boardStageWhere,
  boardWhenParts,
  orderBoardStage,
  type BoardStage,
} from "@/lib/order-board";
import { listProductionAlerts } from "@/lib/order-production-alerts";
import {
  ordersCalendarDayWhere,
  type OrdersCalendarMode,
} from "@/lib/order-production-plan";
import {
  addDaysYmd,
  formatDayNavLabel,
  parseYmd,
  ymdInSaigon,
} from "@/lib/saigon-date";
import { remainAmount } from "@/lib/studio-orders";
import { resolveOrderItemImage } from "@/lib/order-item-image";
import { PAYMENT_METHODS } from "@/lib/payments/methods";
import {
  orderWhereForCityScope,
  roleAtLeast,
  type CityScope,
} from "@/lib/staff-roles";

type CityFilter = "all" | "danang" | "dalat";

const LIST_TAKE = 80;

function resolveCityFilter(
  requested: string | undefined,
  staffScope: CityScope,
): CityFilter {
  if (staffScope === "danang" || staffScope === "dalat") return staffScope;
  if (requested === "danang" || requested === "dalat") return requested;
  return "all";
}

function resolveStatusFilter(raw: string | undefined): BoardStage | "all" {
  if (raw && (BOARD_STAGES as readonly string[]).includes(raw)) {
    return raw as BoardStage;
  }
  // Legacy Active/Deleted links
  if (raw === "deleted" || raw === "archived" || raw === "cancelled") {
    return "cancelled";
  }
  return "all";
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    paid?: string;
    delivery?: string;
    city?: string;
    status?: string;
    view?: string;
    calendar?: string;
    day?: string;
    saved?: string;
    denied?: string;
    cancelled?: string;
    err?: string;
  }>;
}) {
  const staff = await requireStaff({ minRole: "viewer" });
  const { locale, t } = await getAdminT();
  const {
    paid,
    delivery,
    city: cityRaw,
    status: statusRaw,
    view: viewRaw,
    calendar: calendarRaw,
    day: dayRaw,
    saved,
    denied,
    cancelled,
    err,
  } = await searchParams;

  const { readAdminCityView } = await import("@/lib/admin-city-context");
  const cityView = await readAdminCityView(staff.cityScope);
  const cityFilter = resolveCityFilter(
    cityRaw || (cityView === "all" ? undefined : cityView),
    staff.cityScope,
  );
  const statusFilter = resolveStatusFilter(statusRaw || viewRaw);
  const canCancel = roleAtLeast(staff.role, "florist");
  const canOps = roleAtLeast(staff.role, "florist");
  const calendarMode: OrdersCalendarMode =
    calendarRaw === "delivery" ? "delivery" : "work";

  const todayYmd = ymdInSaigon();
  const day = parseYmd(dayRaw) || todayYmd;
  const prevDay = addDaysYmd(day, -1);
  const nextDay = addDaysYmd(day, 1);

  const cityWhere =
    cityFilter === "all"
      ? orderWhereForCityScope(staff.cityScope)
      : orderWhereForCityScope(cityFilter);

  const stageWhere = boardStageWhere(statusFilter);
  const dayWhere = ordersCalendarDayWhere({
    mode: calendarMode,
    day,
    todayYmd,
  });

  const floristQueue =
    staff.role === "florist" || staff.role === "viewer"
      ? {
          NOT: {
            source: "studio",
            acknowledgedAt: null,
            depositRequired: { gt: 0 },
          },
        }
      : {};
  const listWhere = { AND: [cityWhere, stageWhere, dayWhere, floristQueue] };
  const chipWhere = { AND: [cityWhere, dayWhere, floristQueue] };

  const [
    orders,
    countAll,
    countNew,
    countWaiting,
    countMaking,
    countReady,
    countDone,
    countCancelled,
    productionAlerts,
  ] = await Promise.all([
    prisma.order.findMany({
      where: listWhere,
      select: {
        id: true,
        reference: true,
        saleCode: true,
        source: true,
        status: true,
        fulfillment: true,
        acknowledgedAt: true,
        customerName: true,
        phone: true,
        address: true,
        deliveryDate: true,
        deliveryTime: true,
        deliveryTotal: true,
        paymentStatus: true,
        paymentMethod: true,
        depositAmount: true,
        depositRequired: true,
        items: {
          select: {
            name: true,
            qty: true,
            image: true,
            slug: true,
            media: { select: { url: true, sortOrder: true }, orderBy: { sortOrder: "asc" }, take: 1 },
          },
          orderBy: { id: "asc" },
        },
        _count: { select: { items: true } },
      },
      orderBy: [
        { deliveryTime: "asc" },
        { createdAt: "desc" },
      ],
      take: LIST_TAKE,
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("all")] },
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("new")] },
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("waiting")] },
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("making")] },
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("ready")] },
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("done")] },
    }),
    prisma.order.count({
      where: { AND: [chipWhere, boardStageWhere("cancelled")] },
    }),
    listProductionAlerts({
      limit: 20,
      cityScope:
        staff.cityScope === "both" && cityFilter !== "all"
          ? cityFilter
          : staff.cityScope,
    }),
  ]);

  const missingImageItems = orders.flatMap((order) =>
    order.items.filter((item) => !resolveOrderItemImage(item)),
  );
  const catalogImages = missingImageItems.length
    ? await prisma.product.findMany({
        where: {
          published: true,
          OR: [
            { slug: { in: missingImageItems.map((item) => item.slug).filter(Boolean) } },
            { sku: { in: missingImageItems.map((item) => item.slug).filter(Boolean) } },
            { nameVi: { in: missingImageItems.map((item) => item.name).filter(Boolean) } },
            { nameEn: { in: missingImageItems.map((item) => item.name).filter(Boolean) } },
            { nameRu: { in: missingImageItems.map((item) => item.name).filter(Boolean) } },
            { nameKo: { in: missingImageItems.map((item) => item.name).filter(Boolean) } },
            { nameZh: { in: missingImageItems.map((item) => item.name).filter(Boolean) } },
          ],
        },
        select: { slug: true, sku: true, nameVi: true, nameEn: true, nameRu: true, nameKo: true, nameZh: true, image: true },
      })
    : [];

  const counts = {
    new: countNew,
    waiting: countWaiting,
    making: countMaking,
    ready: countReady,
    done: countDone,
    cancelled: countCancelled,
  };
  const alertByOrderId = new Map(
    productionAlerts.map((a) => [a.orderId, a.severity]),
  );

  function listHref(opts: {
    city?: CityFilter;
    status?: BoardStage | "all";
    day?: string;
    calendar?: OrdersCalendarMode;
  }) {
    const q = new URLSearchParams();
    const city = opts.city ?? cityFilter;
    const status = opts.status ?? statusFilter;
    const dayValue = opts.day ?? day;
    const calendar = opts.calendar ?? calendarMode;
    q.set("city", city);
    if (status !== "all") q.set("status", status);
    if (dayValue !== todayYmd) q.set("day", dayValue);
    if (calendar !== "work") q.set("calendar", calendar);
    const s = q.toString();
    return s ? `/admin/orders?${s}` : "/admin/orders";
  }

  const stageLabels: Record<BoardStage, string> = {
    new: t.orders.statusNew,
    waiting: t.orders.statusWaiting,
    making: t.orders.statusMaking,
    ready: t.orders.statusReady,
    done: t.orders.statusDone,
    cancelled: t.orders.statusCancelled,
  };

  const whenLabels = {
    today: t.orders.dayToday,
    tomorrow: t.orders.dayTomorrow,
    noDate: t.orders.dayNoDate,
  };

  const filterChips: { id: BoardStage | "all"; label: string; count: number }[] =
    [
      {
        id: "all",
        label: t.orders.filterAll,
        count: countAll,
      },
      { id: "new", label: stageLabels.new, count: counts.new },
      { id: "waiting", label: stageLabels.waiting, count: counts.waiting },
      { id: "making", label: stageLabels.making, count: counts.making },
      { id: "ready", label: stageLabels.ready, count: counts.ready },
      { id: "done", label: stageLabels.done, count: counts.done },
      {
        id: "cancelled",
        label: stageLabels.cancelled,
        count: counts.cancelled,
      },
    ];

  const dayNavLabel = formatDayNavLabel(
    day,
    todayYmd,
    { today: t.orders.dayToday, tomorrow: t.orders.dayTomorrow },
    locale,
  );

  return (
    <AdminShell
      title={t.orders.title}
      section="orders"
      actions={
        <Link href="/admin/orders/new" className="admin-btn">
          + {t.orders.newOrder}
        </Link>
      }
    >
      <div className="admin-orders-board">
        {denied ? (
          <p className="admin-banner-err">{t.staff.denied}</p>
        ) : null}
        {err === "payment" ? (
          <p className="admin-banner-err">{t.studio.needPayment}</p>
        ) : null}
        <OrderProductionAlertsPanel
          alerts={productionAlerts}
          locale={locale}
          canOps={canOps}
          labels={{
            title: t.orders.alertsTitle,
            mutedUntil: t.orders.alertsMutedUntil,
            openOrder: t.orders.alertsOpenOrder,
            startMaking: t.orders.alertsStartMaking,
            markReady: t.orders.alertsMarkReady,
            mute30: t.orders.alertsMute30,
            reminder: t.orders.alertReminder,
            urgent: t.orders.alertUrgent,
            critical: t.orders.alertCritical,
            empty: t.orders.alertsEmptyMuted,
            deliver: t.orders.alertsDeliver,
            timeLeft: t.orders.alertsTimeLeft,
            timeOverdue: t.orders.alertsTimeOverdue,
            tomorrow: t.orders.dayTomorrow,
          }}
        />

        <div className="admin-orders-toolbar-compact">
          <div
            className="admin-orders-city-select"
            role="tablist"
            aria-label={t.orders.calendarMode}
          >
            <Link
              href={listHref({ calendar: "work" })}
              className={
                calendarMode === "work"
                  ? "admin-orders-mini-chip on"
                  : "admin-orders-mini-chip"
              }
              role="tab"
              aria-selected={calendarMode === "work"}
            >
              {t.orders.calendarWork}
            </Link>
            <Link
              href={listHref({ calendar: "delivery" })}
              className={
                calendarMode === "delivery"
                  ? "admin-orders-mini-chip on"
                  : "admin-orders-mini-chip"
              }
              role="tab"
              aria-selected={calendarMode === "delivery"}
            >
              {t.orders.calendarDelivery}
            </Link>
          </div>
        </div>

        <OrderDayNav
          day={day}
          todayYmd={todayYmd}
          prevHref={listHref({ day: prevDay })}
          nextHref={listHref({ day: nextDay })}
          label={dayNavLabel}
          prevLabel={t.orders.dayPrev}
          nextLabel={t.orders.dayNext}
          pickLabel={
            calendarMode === "work"
              ? t.orders.dayPickWork
              : t.orders.dayPick
          }
          todayLabel={t.orders.dayToday}
          locale={locale}
          city={cityFilter}
          status={statusFilter}
          calendar={calendarMode}
        />

        <div className="admin-orders-status-scroll" role="tablist">
          {filterChips.map((chip) => (
            <Link
              key={chip.id}
              href={listHref({ status: chip.id })}
              className={
                statusFilter === chip.id
                  ? "admin-orders-status-chip on"
                  : "admin-orders-status-chip"
              }
              role="tab"
              aria-selected={statusFilter === chip.id}
            >
              <span>{chip.label}</span>
              <em>{chip.count}</em>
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
              const stage = orderBoardStage(order);
              const code = order.saleCode || order.reference;
              const thumb =
                order.items.map((item) => resolveOrderItemImage(item, catalogImages)).find(Boolean) ||
                "";
              const itemSummary = order.items
                .slice(0, 1)
                .map((item) => `${item.qty}× ${item.name}`)
                .join("");
              const moreItems =
                order._count.items > 1
                  ? ` +${order._count.items - 1}`
                  : "";
              const remain = remainAmount({
                deliveryTotal: order.deliveryTotal,
                paymentStatus: order.paymentStatus,
                depositAmount: order.depositAmount,
              });
              const paidAmount =
                order.paymentStatus === "paid"
                  ? order.deliveryTotal
                  : order.paymentStatus === "deposit"
                    ? Math.max(0, order.depositAmount)
                    : 0;
              const payState =
                order.paymentStatus === "paid" || remain <= 0
                  ? t.orders.fullyPaid
                  : order.status === "delivered" || order.status === "completed"
                    ? `${t.orders.paymentOverdue} · ${formatVnd(remain, locale)}`
                    : paidAmount > 0
                      ? `${t.orders.paidShort} ${formatVnd(paidAmount, locale)} · ${t.orders.amountDue} ${formatVnd(remain, locale)}`
                      : t.orders.awaitingPayment;
              const methodDefinition = PAYMENT_METHODS.find(
                (method) => method.id === order.paymentMethod,
              );
              const paymentMethodLabel =
                order.paymentMethod === "vietqr"
                  ? "VietQR"
                  : order.paymentMethod === "cash"
                    ? t.orders.compact.cash
                    : order.paymentMethod === "transfer"
                      ? t.orders.compact.transfer
                      : order.paymentMethod === "cod"
                        ? t.orders.compact.cod
                        : order.paymentMethod === "cash_pickup"
                          ? t.orders.compact.cashPickup
                          : methodDefinition
                            ? locale === "vi"
                              ? methodDefinition.nameVi
                              : methodDefinition.nameEn
                            : order.paymentMethod;
              const paymentOverdue =
                remain > 0 &&
                order.paymentStatus !== "paid" &&
                (order.status === "delivered" || order.status === "completed");
              const when = boardWhenParts({
                deliveryDate: order.deliveryDate,
                deliveryTime: order.deliveryTime,
                todayYmd,
                // Delivery calendar: suppress redundant Today/Tomorrow on the
                // day you already selected. Work plan: keep relative labels so
                // early-morning next-day jobs show “Tomorrow 07:00”.
                selectedDayYmd: calendarMode === "delivery" ? day : null,
                locale,
                labels: whenLabels,
              });
              const doneLabel = boardDoneLabel(order.fulfillment, {
                delivered: t.orders.statusDelivered,
                pickup: t.orders.statusPickupDone,
              });
              const progressLabels: [string, string, string, string] = [
                t.orders.statusWaiting,
                t.orders.statusMaking,
                t.orders.statusReady,
                doneLabel,
              ];
              const fulfillLabel =
                order.fulfillment === "pickup"
                  ? t.orders.pickupShort
                  : t.orders.deliveryShort;
              const isStudio = order.source === "studio";
              const studioStatusOptions = [
                { value: "new", label: t.orders.statusWaiting },
                { value: "making", label: t.orders.statusMaking },
                { value: "ready", label: t.orders.statusReady },
                { value: "delivered", label: doneLabel },
                { value: "cancelled", label: t.orders.statusCancelled },
              ];
              const shopStatusOptions =
                order.fulfillment === "pickup"
                  ? [
                      { value: "confirmed", label: t.orders.statusWaiting },
                      { value: "preparing", label: t.orders.statusMaking },
                      {
                        value: "ready_for_pickup",
                        label: t.orders.statusReady,
                      },
                      { value: "completed", label: doneLabel },
                      { value: "cancelled", label: t.orders.statusCancelled },
                    ]
                  : [
                      { value: "confirmed", label: t.orders.statusWaiting },
                      { value: "preparing", label: t.orders.statusMaking },
                      {
                        value: "ready_for_dispatch",
                        label: t.orders.statusReady,
                      },
                      { value: "delivered", label: doneLabel },
                      { value: "cancelled", label: t.orders.statusCancelled },
                    ];
              const statusOptions = isStudio
                ? studioStatusOptions
                : shopStatusOptions;
              const statusCurrent = statusOptions.some(
                (row) => row.value === order.status,
              )
                ? order.status
                : statusOptions[0]?.value || order.status;

              const alertSev = alertByOrderId.get(order.id);
              return (
                <article
                  key={order.id}
                  className={`admin-card admin-order-card stage-${stage}${
                    alertSev ? ` alert-${alertSev}` : ""
                  }`}
                >
                  <div className="admin-order-card-main">
                    <div className="admin-order-card-top">
                      <div className="admin-order-when">
                        <span className="admin-order-when-day">{when.day}</span>
                        <span className="admin-order-when-time">{when.time}</span>
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="admin-order-code"
                          prefetch={false}
                        >
                          {code}
                        </Link>
                      </div>
                      <div className="admin-order-card-pay">
                        <strong className="admin-order-card-total">
                          {formatVnd(order.deliveryTotal, locale)}
                        </strong>
                        <span
                          className={`admin-order-card-paystate${
                            remain <= 0 || order.paymentStatus === "paid"
                              ? " is-paid"
                              : paymentOverdue
                                ? " is-overdue"
                                : paidAmount > 0
                                ? " is-partial"
                                : " is-due"
                          }`}
                        >
                          {payState}
                        </span>
                        {paymentMethodLabel ? (
                          <span className="admin-order-card-method">
                            {paymentMethodLabel}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="admin-order-card-body">
                      <div className="admin-order-card-copy">
                        <p className="admin-order-item-text">
                          {itemSummary ? (
                            <strong>
                              {itemSummary}
                              {moreItems}
                            </strong>
                          ) : null}
                          <span className="admin-order-customer">
                            {order.customerName}
                          </span>
                          {order.phone && order.phone !== "—" ? (
                            <a
                              className="admin-order-phone"
                              href={`tel:${order.phone}`}
                            >
                              {order.phone}
                            </a>
                          ) : null}
                        </p>
                        {order.fulfillment !== "pickup" && order.address ? (
                          <p className="admin-order-fulfill">{order.address}</p>
                        ) : null}
                      </div>
                    </div>

                    <div className="admin-order-badges">
                      {canOps && stage !== "new" && stage !== "cancelled" ? (
                        <OrderCardStatus
                          action={
                            isStudio
                              ? setStudioOrderStatusAction
                              : updateShopOrderStatusAction
                          }
                          hidden={
                            isStudio
                              ? {
                                  id: order.id,
                                  returnTo: listHref({}),
                                }
                              : {
                                  orderId: order.id,
                                  returnTo: listHref({}),
                                }
                          }
                          options={statusOptions}
                          current={statusCurrent}
                          ariaLabel={t.orders.orderStatus}
                        />
                      ) : (
                        <span
                          className={`admin-order-badge ${
                            isStudio &&
                            stage === "new" &&
                            order.depositRequired > 0
                              ? "stage-deposit"
                              : `stage-${stage}`
                          }`}
                        >
                          {isStudio && stage === "new" && order.depositRequired > 0
                            ? t.orders.statusDeposit
                            : stageLabels[stage]}
                        </span>
                      )}
                      <span
                        className={`admin-order-badge ${
                          order.fulfillment === "pickup"
                            ? "fulfill-pickup"
                            : "fulfill-delivery"
                        }`}
                      >
                        {fulfillLabel}
                      </span>
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="admin-order-icon-btn admin-order-icon-view"
                        aria-label={t.orders.open}
                        title={t.orders.open}
                        prefetch={false}
                      >
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      </Link>
                      {canCancel && stage !== "cancelled" ? (
                        <OrderCancelButton
                          orderId={order.id}
                          label={t.orders.cancel}
                          confirmLabel={t.orders.cancelConfirm}
                          icon
                        />
                      ) : null}
                    </div>

                    <OrderBoardProgress
                      stage={stage}
                      labels={progressLabels}
                    />
                  </div>

                  {thumb ? (
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="admin-order-photo"
                      prefetch={false}
                    >
                      <Image
                        src={thumb}
                        alt=""
                        width={140}
                        height={160}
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
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
