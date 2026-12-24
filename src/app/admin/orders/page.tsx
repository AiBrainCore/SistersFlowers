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
  const canSwitchCity = staff.cityScope === "both";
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
        depositAmount: true,
        depositRequired: true,
        items: {
          take: 1,
          select: { name: true, qty: true, image: true },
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
      cityScope: staff.cityScope,
    }),
  ]);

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
    <AdminShell title={t.orders.title} section="orders">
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
          }}
        />

        <div className="admin-orders-toolbar-compact">
          <Link
            href="/admin/orders/new"
            className="admin-btn admin-orders-new-btn"
          >
            + {t.orders.newOrder}
          </Link>
          {canSwitchCity ? (
            <div className="admin-orders-city-select">
              {(
                [
                  { id: "all" as const, label: t.orders.cityAll },
                  { id: "danang" as const, label: t.nav.cityDaNang },
                  { id: "dalat" as const, label: t.nav.cityDaLat },
                ] as const
              ).map((chip) => (
                <Link
                  key={chip.id}
                  href={listHref({ city: chip.id })}
                  className={
                    cityFilter === chip.id
                      ? "admin-orders-mini-chip on"
                      : "admin-orders-mini-chip"
                  }
                >
                  {chip.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>

        <div
          className="admin-orders-city-select"
          style={{ marginBottom: 10 }}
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
                order.items.map((item) => item.image || "").find(Boolean) ||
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
                  <div className="admin-order-card-top">
                    <div className="admin-order-when">
                      <span className="admin-order-when-day">{when.day}</span>
                      <span className="admin-order-when-time">{when.time}</span>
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
                    </div>
                  </div>

                  <div className="admin-order-card-body">
                    <div className="admin-order-card-copy">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="admin-order-code"
                        prefetch={false}
                      >
                        {code}
                      </Link>
                      {itemSummary ? (
                        <p className="admin-order-item-text">
                          <strong>
                            {itemSummary}
                            {moreItems}
                          </strong>
                        </p>
                      ) : null}
                      {order.fulfillment !== "pickup" && order.address ? (
                        <p className="admin-order-fulfill">{order.address}</p>
                      ) : order.fulfillment === "pickup" ? (
                        <p className="admin-order-fulfill">{fulfillLabel}</p>
                      ) : null}
                      <p className="admin-order-customer">
                        <strong>{order.customerName}</strong>
                        {order.phone && order.phone !== "—" ? (
                          <>
                            {" · "}
                            <a href={`tel:${order.phone}`}>{order.phone}</a>
                          </>
                        ) : null}
                      </p>
                      <p className="admin-order-money-line">
                        {remain > 0 ? (
                          <>
                            {t.orders.remainCollect}{" "}
                            <strong>{formatVnd(remain, locale)}</strong>
                          </>
                        ) : (
                          <>
                            {t.orders.paidShort}{" "}
                            <strong>
                              {formatVnd(order.deliveryTotal, locale)}
                            </strong>
                          </>
                        )}
                        <span className="admin-order-pay">
                          {" "}
                          · {order.paymentStatus}
                        </span>
                      </p>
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
                          width={72}
                          height={72}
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
                  </div>

                  <OrderBoardProgress
                    stage={stage}
                    labels={progressLabels}
                  />

                  <div className="admin-order-card-actions">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="admin-order-icon-btn"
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
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AdminShell>
  );
}
