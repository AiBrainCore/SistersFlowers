import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import {
  markStudioPaymentAction,
  setStudioOrderStatusAction,
} from "@/app/admin/actions";
import {
  acknowledgeOrderAction,
  confirmShopPaymentAction,
  saveFulfillmentChecklistAction,
  setDeliveryQuoteAction,
  updateDeliveryBookingAction,
  updateShopOrderStatusAction,
} from "@/app/admin/payments/actions";
import { OrderBoardProgress } from "@/components/admin/order-board-progress";
import { formatVnd } from "@/data/products";
import { requireStaff } from "@/lib/admin-auth";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import {
  boardDoneLabel,
  orderBoardStage,
} from "@/lib/order-board";
import { listOrderAudit } from "@/lib/staff-audit";
import { orderMatchesCityScope, roleAtLeast } from "@/lib/staff-roles";
import {
  CHECKLIST_FIELDS,
  CHECKLIST_LABELS,
  checklistComplete,
} from "@/lib/payments/checklist";
import {
  DELIVERY_BOOKING_STATUSES,
  deliveryBookingStatusLabel,
  shopOrderStatusLabel,
} from "@/lib/payments/order-status-labels";
import { remainAmount } from "@/lib/studio-orders";

function studioStatusLabel(status: string, locale: "en" | "vi") {
  const map: Record<string, { en: string; vi: string }> = {
    new: { en: "New", vi: "Mới" },
    making: { en: "Making", vi: "Đang làm" },
    ready: { en: "Ready", vi: "Sẵn sàng" },
    delivered: { en: "Delivered", vi: "Đã giao" },
    cancelled: { en: "Cancelled", vi: "Huỷ" },
  };
  const row = map[status];
  if (!row) return status;
  return locale === "vi" ? row.vi : row.en;
}

/** YYYY-MM-DD → DD-MM-YYYY for staff glance. */
function formatOrderDate(ymd: string | null | undefined) {
  const raw = (ymd || "").trim();
  if (!raw) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return raw;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export const dynamic = "force-dynamic";

export default async function AdminOrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ err?: string; saved?: string }>;
}) {
  const staff = await requireStaff({ minRole: "viewer" });
  const { id } = await params;
  const { err, saved } = await searchParams;
  const { locale, t } = await getAdminT();
  const loc = locale === "en" ? "en" : "vi";

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { media: true } },
      statusHistory: { orderBy: { createdAt: "desc" }, take: 30 },
      payments: { orderBy: { createdAt: "desc" } },
      paymentIntents: { orderBy: { createdAt: "desc" }, take: 3 },
      deliveryBooking: true,
      fulfillmentChecklist: true,
      branch: { include: { city: true } },
      media: true,
    },
  });
  if (!order) notFound();
  if (!orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  const isStudio = order.source === "studio";
  const canEdit = roleAtLeast(staff.role, "manager");
  const canOps = roleAtLeast(staff.role, "florist");
  const checklist = order.fulfillmentChecklist;
  const complete = checklist ? checklistComplete(checklist) : false;
  const intent = order.paymentIntents[0];
  const hasSeparateReceiver = Boolean(
    order.recipientName || order.recipientPhone,
  );
  const titleCode = isStudio
    ? order.saleCode || order.reference
    : order.reference;
  const auditRows = await listOrderAudit(order.id);
  const stage = orderBoardStage(order);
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
  const remain = remainAmount({
    deliveryTotal: order.deliveryTotal,
    paymentStatus: order.paymentStatus,
    depositAmount: order.depositAmount,
  });
  const fulfillLabel =
    order.fulfillment === "pickup"
      ? t.orders.pickupShort
      : t.orders.deliveryShort;
  const deliveryDateLabel = formatOrderDate(order.deliveryDate);
  const productionDateLabel = formatOrderDate(order.productionDate);
  const deliveryTimeLabel = (order.deliveryTime || "").trim() || null;

  const studioStatuses = [
    { value: "new", label: t.orders.statusWaiting },
    { value: "making", label: t.orders.statusMaking },
    { value: "ready", label: t.orders.statusReady },
    { value: "delivered", label: doneLabel },
    { value: "cancelled", label: t.orders.statusCancelled },
  ];

  const shopStatuses =
    order.fulfillment === "pickup"
      ? [
          { value: "confirmed", label: t.orders.statusWaiting },
          { value: "preparing", label: t.orders.statusMaking },
          { value: "ready_for_pickup", label: t.orders.statusReady },
          { value: "completed", label: doneLabel },
          { value: "cancelled", label: t.orders.statusCancelled },
        ]
      : [
          { value: "confirmed", label: t.orders.statusWaiting },
          { value: "preparing", label: t.orders.statusMaking },
          { value: "ready_for_dispatch", label: t.orders.statusReady },
          { value: "delivered", label: doneLabel },
          { value: "cancelled", label: t.orders.statusCancelled },
        ];

  return (
    <AdminShell title={`${t.orders.ref} ${titleCode}`} section="orders">
      <div className="admin-order-detail">
        <p className="admin-order-detail-nav">
          <Link href="/admin/orders">← {t.common.backToList}</Link>
          {canEdit ? (
            <Link href={`/admin/orders/${order.id}/edit`}>
              {t.orders.editDetails}
            </Link>
          ) : null}
          <span style={{ opacity: 0.65 }}>
            {isStudio ? t.orders.sourceStudio : t.orders.sourceWeb} ·{" "}
            {fulfillLabel}
          </span>
        </p>

        {saved ? (
          <p className="admin-orders-flash">{t.common.saved}</p>
        ) : null}
        {err === "checklist" ? (
          <p className="admin-banner-err">{t.orders.checklistRequired}</p>
        ) : null}
        {err === "payment" ? (
          <p className="admin-banner-err">{t.studio.needPayment}</p>
        ) : null}

        <div className="admin-card admin-order-detail-card">
          <div className="admin-order-card-top">
            <div className="admin-order-detail-when">
              <span className="admin-order-detail-when-time">
                {deliveryTimeLabel || "—"}
              </span>
              {deliveryDateLabel ? (
                <span className="admin-order-detail-when-date">
                  · {deliveryDateLabel}
                </span>
              ) : null}
            </div>
            <div className="admin-order-badges">
              <span className={`admin-order-badge stage-${stage}`}>
                {stage === "done"
                  ? doneLabel
                  : stage === "new"
                    ? t.orders.statusNew
                    : stage === "waiting"
                      ? t.orders.statusWaiting
                      : stage === "making"
                        ? t.orders.statusMaking
                        : stage === "ready"
                          ? t.orders.statusReady
                          : t.orders.statusCancelled}
              </span>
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
          <OrderBoardProgress stage={stage} labels={progressLabels} />
          {stage === "new" && order.source !== "studio" ? (
            <p className="admin-order-detail-hint" style={{ marginTop: 8, fontSize: 13, opacity: 0.8 }}>
              {t.orders.awaitingPaymentHint}
            </p>
          ) : null}
        </div>

        <div className="admin-card admin-order-detail-card">
          <h2>{t.orders.customer}</h2>
          <div className="admin-order-detail-facts">
            <div className="admin-order-detail-fact">
              <span className="admin-order-detail-label">{t.orders.buyer}</span>
              <div className="admin-order-detail-value">
                <strong>{order.customerName}</strong>
                {order.phone && order.phone !== "—" ? (
                  <a href={`tel:${order.phone}`}>{order.phone}</a>
                ) : null}
                {order.email ? <span>{order.email}</span> : null}
                {order.anonymousSender ? (
                  <span className="admin-order-detail-flag">
                    {t.orders.anonymousSender}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="admin-order-detail-fact">
              <span className="admin-order-detail-label">
                {t.orders.receiver}
              </span>
              <div className="admin-order-detail-value">
                {hasSeparateReceiver ? (
                  <>
                    <strong>{order.recipientName || "—"}</strong>
                    {order.recipientPhone ? (
                      <a href={`tel:${order.recipientPhone}`}>
                        {order.recipientPhone}
                      </a>
                    ) : null}
                  </>
                ) : (
                  <span className="admin-order-detail-muted">
                    {t.orders.sameAsBuyer}
                  </span>
                )}
              </div>
            </div>
            <div className="admin-order-detail-fact">
              <span className="admin-order-detail-label">{fulfillLabel}</span>
              <div className="admin-order-detail-value">
                <strong>{order.address || "—"}</strong>
                {deliveryDateLabel || deliveryTimeLabel ? (
                  <span>
                    {[deliveryDateLabel, deliveryTimeLabel]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                ) : null}
                {productionDateLabel ? (
                  <span>
                    {t.orders.productionDate}: {productionDateLabel}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
          {order.cardMessage ? (
            <div className="admin-order-detail-extra">
              <span className="admin-order-detail-label">
                {t.orders.cardMessage}
              </span>
              <em>“{order.cardMessage}”</em>
            </div>
          ) : null}
          {order.notes ? (
            <div className="admin-order-detail-extra">
              <span className="admin-order-detail-label">{t.orders.notes}</span>
              <div>{order.notes}</div>
            </div>
          ) : null}
        </div>

        <div className="admin-card admin-order-detail-card admin-order-detail-card-commerce">
          <h2>
            {t.orders.items} · {t.orders.payment}
          </h2>
          <div className="admin-order-detail-commerce">
            <div className="admin-order-detail-items">
              {order.items.map((item) => (
                <div key={item.id} className="admin-order-detail-item">
                  {item.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.image}
                      alt=""
                      width={132}
                      height={132}
                      className="admin-order-detail-thumb"
                    />
                  ) : (
                    <div
                      className="admin-order-detail-thumb admin-order-detail-thumb-empty"
                      aria-hidden
                    />
                  )}
                  <div className="admin-order-detail-item-copy">
                    <strong>
                      {item.qty}× {item.name}
                    </strong>
                    {item.size ? (
                      <span className="admin-order-detail-muted">
                        {" "}
                        · {item.size}
                      </span>
                    ) : null}
                    <div className="admin-order-detail-item-price">
                      {formatVnd(item.price, locale)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="admin-order-detail-money">
              <div className="admin-order-detail-total">
                <div className="admin-order-detail-breakline">
                  <span>{t.orders.items}</span>
                  <strong>{formatVnd(order.subtotal, locale)}</strong>
                </div>
                {order.deliveryFee ? (
                  <div className="admin-order-detail-breakline">
                    <span>{t.orders.deliveryFee}</span>
                    <strong>{formatVnd(order.deliveryFee, locale)}</strong>
                  </div>
                ) : null}
                <div className="admin-order-detail-breakline admin-order-detail-breakline-total">
                  <span>{t.orders.total}</span>
                  <strong>{formatVnd(order.deliveryTotal, locale)}</strong>
                </div>
                <div className="admin-order-detail-paymeta">
                  {order.paymentStatus}
                  {order.paymentMethod ? ` · ${order.paymentMethod}` : ""}
                  {intent ? ` · ${intent.method}` : ""}
                  {order.paymentStatus === "deposit"
                    ? ` · ${t.studio.deposit} ${formatVnd(order.depositAmount, locale)}`
                    : ""}
                  {remain > 0
                    ? ` · ${t.orders.remainCollect} ${formatVnd(remain, locale)}`
                    : ""}
                </div>
              </div>
              {canOps ? (
                <div className="admin-order-detail-actions">
                  {isStudio ? (
                    <>
                      {order.paymentStatus !== "paid" ? (
                        <form
                          action={markStudioPaymentAction}
                          className="admin-order-pay-form"
                        >
                          <input type="hidden" name="id" value={order.id} />
                          <input
                            type="hidden"
                            name="returnTo"
                            value={`/admin/orders/${order.id}`}
                          />
                          <div className="admin-order-pay-row">
                            <label className="admin-field admin-order-pay-field">
                              <span>{t.studio.amountReceived}</span>
                              <input
                                name="amount"
                                type="number"
                                required
                                min={1000}
                                step={1000}
                                defaultValue={
                                  remain > 0 ? remain : order.deliveryTotal
                                }
                                inputMode="numeric"
                              />
                            </label>
                            <button
                              type="submit"
                              className="admin-btn admin-btn-sm"
                            >
                              {t.studio.recordPayment}
                            </button>
                          </div>
                          <p className="admin-order-pay-hint">
                            {t.studio.payHint
                              .replace(
                                "{received}",
                                formatVnd(
                                  order.paymentStatus === "deposit"
                                    ? order.depositAmount
                                    : 0,
                                  locale,
                                ),
                              )
                              .replace(
                                "{total}",
                                formatVnd(order.deliveryTotal, locale),
                              )
                              .replace("{remain}", formatVnd(remain, locale))}
                          </p>
                        </form>
                      ) : null}
                    </>
                  ) : (
                    <>
                      {order.paymentStatus !== "paid" ? (
                        <form action={confirmShopPaymentAction}>
                          <input
                            type="hidden"
                            name="orderId"
                            value={order.id}
                          />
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
                      {!order.acknowledgedAt &&
                      order.paymentStatus === "paid" ? (
                        <form action={acknowledgeOrderAction}>
                          <input
                            type="hidden"
                            name="orderId"
                            value={order.id}
                          />
                          <button
                            type="submit"
                            className="admin-btn secondary admin-btn-sm"
                          >
                            {t.orders.acknowledge}
                          </button>
                        </form>
                      ) : null}
                      {order.status === "awaiting_delivery_quote" ? (
                        <form
                          action={setDeliveryQuoteAction}
                          className="admin-order-pay-form"
                        >
                          <input
                            type="hidden"
                            name="orderId"
                            value={order.id}
                          />
                          <div className="admin-order-pay-row">
                            <label className="admin-field admin-order-pay-field">
                              <span>{t.orders.quoteFee}</span>
                              <input
                                name="deliveryFee"
                                type="number"
                                required
                                min={0}
                                step={1000}
                              />
                            </label>
                            <button
                              type="submit"
                              className="admin-btn admin-btn-sm"
                            >
                              {t.orders.sendQuote}
                            </button>
                          </div>
                        </form>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="admin-card admin-order-detail-card">
          <h2>{t.orders.orderStatus}</h2>
          {isStudio ? (
            <form
              action={setStudioOrderStatusAction}
              className="admin-order-status-form"
            >
              <input type="hidden" name="id" value={order.id} />
              <div className="admin-order-status-compact">
                {studioStatuses.map((row) => (
                  <label
                    key={row.value}
                    className={`admin-choice admin-order-status-choice${
                      order.status === row.value ? " on" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={row.value}
                      defaultChecked={order.status === row.value}
                    />
                    {row.label}
                  </label>
                ))}
              </div>
              <button type="submit" className="admin-btn admin-btn-sm">
                {t.common.update}
              </button>
            </form>
          ) : (
            <>
              <form
                action={updateShopOrderStatusAction}
                className="admin-order-status-form"
              >
                <input type="hidden" name="orderId" value={order.id} />
                <div className="admin-order-status-compact">
                  {shopStatuses.map((row) => (
                    <label
                      key={row.value}
                      className={`admin-choice admin-order-status-choice${
                        order.status === row.value ? " on" : ""
                      }`}
                    >
                      <input
                        type="radio"
                        name="status"
                        value={row.value}
                        defaultChecked={order.status === row.value}
                      />
                      {row.label}
                    </label>
                  ))}
                </div>
                <button type="submit" className="admin-btn admin-btn-sm">
                  {t.common.update}
                </button>
              </form>
              <form
                action={saveFulfillmentChecklistAction}
                style={{ marginTop: 12 }}
              >
                <input type="hidden" name="orderId" value={order.id} />
                <div className="admin-check-list">
                  {CHECKLIST_FIELDS.map((field) => (
                    <label key={field} className="admin-check">
                      <input
                        type="checkbox"
                        name={field}
                        defaultChecked={Boolean(checklist?.[field])}
                      />
                      <span>
                        {locale === "vi"
                          ? CHECKLIST_LABELS[field].vi
                          : CHECKLIST_LABELS[field].en}
                      </span>
                    </label>
                  ))}
                </div>
                <label className="admin-field" style={{ marginBottom: 0 }}>
                  <span>{t.orders.checklistOverride}</span>
                  <input
                    name="overrideNote"
                    defaultValue={checklist?.overrideNote || ""}
                  />
                </label>
                <p style={{ fontSize: 12, opacity: 0.7, margin: "6px 0" }}>
                  {complete
                    ? t.orders.checklistComplete
                    : t.orders.checklistIncomplete}
                </p>
                <button type="submit" className="admin-btn admin-btn-sm">
                  {t.common.save}
                </button>
              </form>
              {order.fulfillment === "delivery" ? (
                <form
                  action={updateDeliveryBookingAction}
                  style={{ marginTop: 12 }}
                >
                  <h2 style={{ fontSize: 15 }}>{t.orders.deliveryOps}</h2>
                  <input type="hidden" name="orderId" value={order.id} />
                  <input
                    type="hidden"
                    name="provider"
                    value={order.deliveryBooking?.provider || "grab_manual"}
                  />
                  <div className="admin-order-status-compact admin-choice-row">
                    {DELIVERY_BOOKING_STATUSES.map((status) => {
                      const current =
                        order.deliveryBooking?.status ||
                        "awaiting_arrangement";
                      return (
                        <label
                          key={status}
                          className={`admin-choice${
                            current === status ? " on" : ""
                          }`}
                        >
                          <input
                            type="radio"
                            name="status"
                            value={status}
                            defaultChecked={current === status}
                          />
                          {deliveryBookingStatusLabel(status, loc)}
                        </label>
                      );
                    })}
                  </div>
                  <div
                    className="admin-order-detail-split"
                    style={{ marginTop: 8 }}
                  >
                    <label className="admin-field">
                      <span>{t.orders.bookingRef}</span>
                      <input
                        name="bookingRef"
                        defaultValue={order.deliveryBooking?.bookingRef || ""}
                      />
                    </label>
                    <label className="admin-field">
                      <span>{t.orders.courier}</span>
                      <input
                        name="courierName"
                        defaultValue={
                          order.deliveryBooking?.courierName || ""
                        }
                      />
                    </label>
                    <label className="admin-field">
                      <span>{t.orders.courierPhone}</span>
                      <input
                        name="courierPhone"
                        defaultValue={
                          order.deliveryBooking?.courierPhone || ""
                        }
                      />
                    </label>
                    <label className="admin-field">
                      <span>{t.orders.actualCost}</span>
                      <input
                        name="actualCost"
                        defaultValue={
                          order.deliveryBooking?.actualCost ?? ""
                        }
                      />
                    </label>
                  </div>
                  <label className="admin-field">
                    <span>{t.orders.notes}</span>
                    <input
                      name="notes"
                      defaultValue={order.deliveryBooking?.notes || ""}
                    />
                  </label>
                  <button type="submit" className="admin-btn admin-btn-sm">
                    {t.common.update}
                  </button>
                </form>
              ) : null}
            </>
          )}
        </div>

        <div className="admin-card admin-order-detail-card">
          <h2>{t.orders.timeline}</h2>
          <ul className="admin-order-detail-log">
            {order.statusHistory.map((h) => (
              <li key={h.id}>
                {h.createdAt.toLocaleString(loc === "vi" ? "vi-VN" : "en-GB")}{" "}
                ·{" "}
                {h.fromStatus
                  ? isStudio
                    ? studioStatusLabel(h.fromStatus, loc)
                    : shopOrderStatusLabel(h.fromStatus, loc)
                  : "—"}{" "}
                →{" "}
                <strong>
                  {isStudio
                    ? studioStatusLabel(h.toStatus, loc)
                    : shopOrderStatusLabel(h.toStatus, loc)}
                </strong>
                {h.note ? ` · ${h.note}` : ""} · {h.actor}
              </li>
            ))}
          </ul>
        </div>

        <div className="admin-card admin-order-detail-card">
          <h2>{t.orders.auditLog}</h2>
          {auditRows.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>
              {t.orders.auditEmpty}
            </p>
          ) : (
            <ul className="admin-order-detail-log">
              {auditRows.map((row) => (
                <li key={row.id}>
                  {row.createdAt.toLocaleString(
                    loc === "vi" ? "vi-VN" : "en-GB",
                  )}{" "}
                  · <strong>{row.summary}</strong>
                  {" · "}
                  {row.staffName || row.staffEmail || "—"}
                  {row.role ? ` (${row.role})` : ""}
                  {" · "}
                  {row.action}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </AdminShell>
  );
}
