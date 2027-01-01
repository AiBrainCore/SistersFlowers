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
  setDeliveryQuoteAction,
  updateShopOrderStatusAction,
} from "@/app/admin/payments/actions";
import { OrderActivityHistory } from "@/components/admin/order-activity-history";
import { OrderBoardProgress } from "@/components/admin/order-board-progress";
import { OrderBalanceMethod } from "@/components/admin/order-balance-method";
import { OrderPaymentShare } from "@/components/admin/order-payment-share";
import { OrderInvoiceSummary } from "@/components/admin/order-invoice-summary";
import compact from "@/components/admin/order-payment-compact.module.css";
import { PAYMENT_METHODS } from "@/lib/payments/methods";
import { formatVnd } from "@/data/products";
import { requireStaff } from "@/lib/admin-auth";
import { buildOrderActivityFeed } from "@/lib/order-activity";
import { prisma } from "@/lib/db";
import { getAdminT } from "@/lib/admin-locale";
import {
  boardDoneLabel,
  orderBoardStage,
} from "@/lib/order-board";
import { evaluateOrderProductionAlert } from "@/lib/order-production-alerts";
import { listOrderAudit } from "@/lib/staff-audit";
import { orderMatchesCityScope, roleAtLeast } from "@/lib/staff-roles";
import { remainAmount } from "@/lib/studio-orders";
import { resolveOrderItemImage, type CatalogImageCandidate } from "@/lib/order-item-image";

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
  searchParams: Promise<{ err?: string; saved?: string; invoiceError?: string; invoiceSaved?: string }>;
}) {
  const staff = await requireStaff({ minRole: "viewer" });
  const { id } = await params;
  const { err, saved, invoiceError, invoiceSaved } = await searchParams;
  const { locale, t } = await getAdminT();
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: { include: { media: true } },
      statusHistory: { orderBy: { createdAt: "desc" }, take: 30 },
      payments: { orderBy: { createdAt: "desc" } },
      paymentIntents: { orderBy: { createdAt: "desc" }, take: 12 },
      branch: { include: { city: true } },
      media: true,
    },
  });
  if (!order) notFound();
  if (!orderMatchesCityScope(staff.cityScope, order)) {
    redirect("/admin/orders?denied=city");
  }

  const isStudio = order.source === "studio";
  const acquisitionSourceLabels: Record<string, string> = {
    google: t.orders.acquisitionSourceGoogle,
    instagram: t.orders.acquisitionSourceInstagram,
    facebook: t.orders.acquisitionSourceFacebook,
    tiktok: t.orders.acquisitionSourceTiktok,
    zalo: t.orders.acquisitionSourceZalo,
    referral: t.orders.acquisitionSourceReferral,
    hotel_partner: t.orders.acquisitionSourceHotelPartner,
    storefront: t.orders.acquisitionSourceStorefront,
    returning_customer: t.orders.acquisitionSourceReturning,
    website: t.orders.acquisitionSourceWebsite,
    other: t.orders.acquisitionSourceOther,
    unknown: t.orders.acquisitionSourceUnknown,
  };
  const canEdit = roleAtLeast(staff.role, "manager");
  const canOps = roleAtLeast(staff.role, "florist");
  if (
    order.source === "studio" &&
    (order.paymentStatus !== "paid" ||
      order.paymentIntents.some((row) => row.status === "pending"))
  ) {
    const { syncStudioPaymentIntents } = await import(
      "@/lib/payments/studio-intents"
    );
    await syncStudioPaymentIntents(order.id);
    const refreshed = await prisma.order.findUnique({
      where: { id: order.id },
      include: {
        paymentIntents: { orderBy: { createdAt: "desc" }, take: 12 },
        payments: { orderBy: { createdAt: "desc" } },
      },
    });
    if (refreshed) Object.assign(order, refreshed);
  }
  const { activeStudioIntent, visiblePaymentIntents } = await import(
    "@/lib/payments/studio-intents"
  );
  const visibleIntents = visiblePaymentIntents(order, order.paymentIntents);
  const intent =
    order.source === "studio"
      ? activeStudioIntent(order, visibleIntents)
      : order.paymentIntents[0];
  const { parseAccountSnapshot } = await import("@/lib/payments/account-scope");
  const { parseSellerSnapshot, sellerDisplayName } = await import("@/lib/sellers");
  const { mailPublicSiteUrl } = await import("@/lib/mail/config");
  const accountSnapshot = parseAccountSnapshot(intent?.accountSnapshot);
  const sellerSnapshot = parseSellerSnapshot(order.sellerSnapshot);
  const payLocale =
    order.locale === "en" ||
    order.locale === "ru" ||
    order.locale === "ko" ||
    order.locale === "zh"
      ? order.locale
      : "vi";
  const payUrl =
    order.trackingToken && intent?.qrImageUrl
      ? mailPublicSiteUrl(`/${payLocale}/order/pay/${order.trackingToken}`)
      : null;
  const showPaymentShare = Boolean(
    canOps &&
    visibleIntents.some((row) => row.id === intent?.id) &&
      intent?.qrImageUrl &&
      payUrl &&
      order.paymentStatus !== "paid" &&
      intent.status !== "paid",
  );
  const hasSeparateReceiver = Boolean(
    order.recipientName || order.recipientPhone,
  );
  const titleCode = isStudio
    ? order.saleCode || order.reference
    : order.reference;
  const auditRows = (await listOrderAudit(order.id, 60))
    .filter((row) => {
      const finance = row.action === "order.billing" || row.action.startsWith("order.invoice") || row.action === "order.finance.refund";
      return !finance || roleAtLeast(staff.role, "manager");
    })
    .map((row) => {
      if (row.action === "order.billing") return { ...row, summary: t.invoices.billingChanged, meta: null };
      if (row.action === "order.invoice.start") return { ...row, summary: t.invoices.processing, meta: null };
      if (row.action === "order.invoice.reviewed") return { ...row, summary: t.invoices.reviewed, meta: null };
      if (row.action.startsWith("order.invoice")) return { ...row, summary: t.invoices.issued, meta: null };
      if (row.action.startsWith("order.finance.")) {
        const labels: Record<string, string> = {
          arrived: t.invoices.arrived,
          refused: t.invoices.refused,
          redelivery: t.invoices.redeliveryEvent,
          handover_corrected: t.invoices.handoverCorrected,
          refund: t.invoices.refund,
        };
        return { ...row, summary: labels[row.action.slice("order.finance.".length)] || t.invoices.event, meta: null };
      }
      return row;
    });
  const activityEvents = buildOrderActivityFeed({
    source: order.source,
    audit: auditRows,
    history: order.statusHistory,
  });
  const missingImageItems = order.items.filter((item) => !resolveOrderItemImage(item));
  const catalogImages: CatalogImageCandidate[] = missingImageItems.length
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
  const productionAlert = evaluateOrderProductionAlert(order);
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
  const paidShown =
    order.paymentStatus === "paid"
      ? order.deliveryTotal
      : Math.max(0, order.deliveryTotal - remain);
  const sellerReady = Boolean(order.sellerId && sellerSnapshot);
  const depositStillDue =
    order.depositRequired > 0 && order.depositAmount < order.depositRequired;
  const confirmPaymentLabel = depositStillDue
    ? t.orders.confirmDeposit
    : paidShown > 0 && remain > 0
      ? t.orders.confirmRemaining
      : t.orders.confirmPayment;
  const paymentStateLabel =
    remain <= 0 || order.paymentStatus === "paid"
      ? t.orders.fullyPaid
      : order.status === "delivered" || order.status === "completed"
        ? t.orders.paymentOverdue
        : paidShown > 0
          ? t.orders.amountDue
          : t.orders.awaitingPayment;
  const paymentIsOverdue =
    remain > 0 &&
    order.paymentStatus !== "paid" &&
    (order.status === "delivered" || order.status === "completed");
  const displayedMethod =
    isStudio && order.paymentStatus !== "paid" && order.balanceMethod === "cash" &&
    order.paymentStatus !== "cod" && !depositStillDue
      ? "cash"
      : order.paymentMethod;
  const methodDefinition = PAYMENT_METHODS.find((m) => m.id === displayedMethod);
  const methodLabel =
    displayedMethod === "vietqr" ? "VietQR" :
    displayedMethod === "cash" ? t.orders.compact.cash :
    displayedMethod === "transfer" ? t.orders.compact.transfer :
    displayedMethod === "cod" ? t.orders.compact.cod :
    displayedMethod === "cash_pickup" ? t.orders.compact.cashPickup :
    displayedMethod === "whatsapp" ? t.orders.compact.chat :
    methodDefinition
      ? (locale === "vi" ? methodDefinition.nameVi : methodDefinition.nameEn)
      : displayedMethod;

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
    <AdminShell
      title={`${t.orders.ref} ${titleCode}`}
      section="orders"
      hideCityBar
    >
      <div className="admin-order-detail">
        <div className="admin-order-detail-nav">
          <Link href="/admin/orders">← {t.common.backToList}</Link>
          <span style={{ opacity: 0.65 }}>
            {isStudio ? t.orders.sourceStudio : t.orders.sourceWeb} ·{" "}
            {fulfillLabel}
          </span>
          {canEdit ? (
            <Link
              href={`/admin/orders/${order.id}/edit`}
              className="admin-btn admin-btn-sm"
            >
              {t.orders.editDetails}
            </Link>
          ) : null}
        </div>
        {saved ? (
          <p className="admin-orders-flash">{t.common.saved}</p>
        ) : null}
        {productionAlert ? (
          <div
            className={`admin-prod-alert-banner severity-${productionAlert.severity}`}
            role="status"
          >
            <strong>
              {productionAlert.severity === "critical"
                ? t.orders.alertCritical
                : productionAlert.severity === "urgent"
                  ? t.orders.alertUrgent
                  : t.orders.alertReminder}
            </strong>
            <span>
              {locale === "vi"
                ? productionAlert.messageVi
                : productionAlert.messageEn}
            </span>
          </div>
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
              <span
                className={`admin-order-badge ${
                  isStudio && stage === "new" && order.depositRequired > 0
                    ? order.depositAmount >= order.depositRequired
                      ? "stage-deposit-received"
                      : "stage-deposit"
                    : `stage-${stage}`
                }`}
              >
                {stage === "done"
                  ? doneLabel
                  : stage === "new"
                    ? isStudio && order.depositRequired > 0
                      ? t.orders.statusDeposit
                      : t.orders.statusNew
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
          <div className="admin-order-status-inline">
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
              </>
            )}
          </div>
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
                {isStudio ? (
                  <span>
                    {t.orders.acquisitionSource}:{" "}
                    {order.acquisitionSource
                      ? acquisitionSourceLabels[order.acquisitionSource] ||
                        t.orders.acquisitionSourceNotRecorded
                      : t.orders.acquisitionSourceNotRecorded}
                    {order.acquisitionSource === "other" &&
                    order.acquisitionSourceDetail
                      ? ` · ${order.acquisitionSourceDetail}`
                      : ""}
                  </span>
                ) : null}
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
          <div className={compact.header}>
            <h2>{t.orders.orderPayment}</h2>
            <span className={`${compact.status} ${order.paymentStatus === "paid" || remain <= 0 ? compact.paid : paymentIsOverdue ? compact.overdue : compact.pending}`}>
              {paymentStateLabel}
            </span>
          </div>
          <div className={`${compact.grid} ${order.paymentStatus === "paid" ? compact.settled : ""}`}>
            <div className={compact.items}>
            <div className="admin-order-detail-items">
              <h3 className={compact.heading}>{t.orders.compact.items}</h3>
              {order.items.map((item) => {
                const itemImage = resolveOrderItemImage(item, catalogImages);
                return (
                  <div key={item.id} className="admin-order-detail-item">
                    {itemImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={itemImage}
                        alt={item.name}
                        width={56}
                        height={56}
                        className="admin-order-detail-thumb"
                      />
                    ) : (
                      <div
                        className="admin-order-detail-thumb admin-order-detail-thumb-empty"
                        aria-hidden
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="22"
                          height="22"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <rect x="3" y="4" width="18" height="16" rx="2" />
                          <circle cx="8.5" cy="9" r="1.5" />
                          <path d="m21 15-5-5L5 20" />
                        </svg>
                      </div>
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
                );
              })}
            </div>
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
            </div>
            </div>
            <div className={compact.payment}>
              <h3 className={compact.heading}>
                {t.orders.compact.payment}
                {methodLabel ? (
                  <span className={compact.method}>{methodLabel}</span>
                ) : null}
              </h3>
              <div className={compact.paymentSummary}>
                {paidShown > 0 ? (
                  <span>{t.orders.paidShort} <strong>{formatVnd(paidShown, locale)}</strong></span>
                ) : null}
                {remain > 0 && order.paymentStatus !== "cod" ? (
                  <span className={compact.due}>
                    {t.orders.amountDue} <strong>{formatVnd(remain, locale)}</strong>
                  </span>
                ) : null}
                {order.paymentStatus === "cod" ? (
                  <span className={compact.due}>
                    {t.orders.amountDue} <strong>{formatVnd(Math.max(0, order.deliveryTotal - paidShown), locale)}</strong>
                  </span>
                ) : null}
              </div>
              {isStudio && order.paymentSetupError ? (
                <p className="admin-banner-err">{order.paymentSetupError}</p>
              ) : null}
              {sellerReady && isStudio
                ? [...visibleIntents]
                    .sort((a, b) => {
                      const rank = (purpose: string) =>
                        purpose === "deposit" || purpose === "full" ? 0 : 1;
                      return rank(a.purpose) - rank(b.purpose);
                    })
                    .map((row) => {
                      const snap = parseAccountSnapshot(row.accountSnapshot);
                      const rowPayUrl = order.trackingToken
                        ? mailPublicSiteUrl(
                            `/${payLocale}/order/pay/${order.trackingToken}`,
                          )
                        : null;
                      if (!canOps || !row.qrImageUrl || !rowPayUrl) return null;
                      return (
                        <OrderPaymentShare
                          key={row.id}
                          qrImageUrl={row.qrImageUrl}
                          payUrl={rowPayUrl}
                          fileName={`sf-${titleCode}-${row.purpose}-qr.png`}
                          amountLabel={formatVnd(row.amount, locale)}
                          bankName={snap?.bankName || ""}
                          accountName={snap?.accountName || ""}
                          accountNumber={snap?.accountNumber || ""}
                          transferRef={row.reference}
                          sellerLabel={
                            sellerSnapshot
                              ? `${sellerDisplayName(sellerSnapshot, locale)} · ${sellerSnapshot.taxCode}`
                              : ""
                          }
                          showAmount={visibleIntents.length > 1 || row.amount !== remain}
                          showTitle={visibleIntents.length > 1 || row.amount !== remain}
                          labels={{
                            title:
                              row.purpose === "deposit"
                                ? t.orders.payShareDeposit
                                : row.purpose === "balance"
                                  ? t.orders.payShareBalance
                                  : t.orders.payShareTitle,
                            hint: t.orders.payShareHint,
                            copyLink: t.orders.compact.copyLink,
                            enlarge: t.orders.compact.enlarge,
                            close: t.orders.compact.close,
                            copyError: t.orders.compact.copyError,
                            payLink: t.orders.compact.copyLink,
                            copy: t.orders.payShareCopy,
                            copied: t.orders.payShareCopied,
                            saveQr: t.orders.compact.shareQr,
                            savingQr: t.orders.payShareSavingQr,
                            saveQrError: t.orders.payShareSaveQrError,
                            bank: t.orders.payShareBank,
                            accountName: t.orders.payShareAccountName,
                            accountNumber: t.orders.payShareAccountNumber,
                            transferRef: t.orders.compact.reference,
                            amount: t.orders.payShareAmount,
                            seller: t.orders.payShareSeller,
                          }}
                        />
                      );
                    })
                : sellerReady && showPaymentShare && intent?.qrImageUrl && payUrl ? (
                <OrderPaymentShare
                  qrImageUrl={intent.qrImageUrl}
                  payUrl={payUrl}
                  fileName={`sf-${titleCode}-qr.png`}
                  amountLabel={formatVnd(intent.amount, locale)}
                  bankName={accountSnapshot?.bankName || ""}
                  accountName={accountSnapshot?.accountName || ""}
                  accountNumber={accountSnapshot?.accountNumber || ""}
                  transferRef={intent.reference}
                  showAmount={intent.amount !== remain}
                  showTitle={intent.amount !== remain}
                  sellerLabel={
                    sellerSnapshot
                      ? `${sellerDisplayName(sellerSnapshot, locale)} · ${sellerSnapshot.taxCode}`
                      : ""
                  }
                  labels={{
                    title: t.orders.payShareTitle,
                    hint: t.orders.payShareHint,
                    copyLink: t.orders.compact.copyLink,
                    enlarge: t.orders.compact.enlarge,
                    close: t.orders.compact.close,
                    copyError: t.orders.compact.copyError,
                    payLink: t.orders.compact.copyLink,
                    copy: t.orders.payShareCopy,
                    copied: t.orders.payShareCopied,
                    saveQr: t.orders.compact.shareQr,
                    savingQr: t.orders.payShareSavingQr,
                    saveQrError: t.orders.payShareSaveQrError,
                    bank: t.orders.payShareBank,
                    accountName: t.orders.payShareAccountName,
                    accountNumber: t.orders.payShareAccountNumber,
                    transferRef: t.orders.compact.reference,
                    amount: t.orders.payShareAmount,
                    seller: t.orders.payShareSeller,
                  }}
                />
              ) : null}
              {canOps &&
              sellerReady &&
              order.paymentStatus !== "paid" &&
              order.paymentMethod === "vietqr" &&
              !(isStudio && order.balanceMethod === "cash" && !depositStillDue &&
                (order.depositRequired > 0 || order.depositAmount > 0)) &&
              !intent?.qrImageUrl &&
              !order.paymentSetupError ? (
                <p className="admin-order-detail-hint">{t.orders.payShareMissing}</p>
              ) : null}
            </div>
            <div className={compact.actions}>
              <h3 className={compact.heading}>{t.orders.compact.actions}</h3>
              {canOps ? (
                <div className="admin-order-detail-actions">
                  {isStudio ? (
                    <>
                      {order.paymentStatus !== "paid" ? (
                        <>
                          {remain > 0 &&
                          !depositStillDue ? (
                            <OrderBalanceMethod
                              orderId={order.id}
                              value={
                                sellerReady
                                  ? order.balanceMethod || "vietqr"
                                  : "cash"
                              }
                              label={t.orders.paymentMethod}
                              cashLabel={t.studio.cash}
                              savedLabel={t.common.saved}
                              errorLabel={t.orders.paymentMethodError}
                            />
                          ) : null}
                          <form action={markStudioPaymentAction}>
                            <input type="hidden" name="id" value={order.id} />
                            {sellerReady && intent && order.balanceMethod !== "cash" ? (
                              <input type="hidden" name="intentId" value={intent.id} />
                            ) : null}
                            <input
                              type="hidden"
                              name="method"
                              value={
                                sellerReady && intent && order.balanceMethod !== "cash"
                                  ? "vietqr"
                                  : "cash"
                              }
                            />
                            <input
                              type="hidden"
                              name="returnTo"
                              value={`/admin/orders/${order.id}`}
                            />
                            <button type="submit" className="admin-btn admin-btn-sm">
                              {confirmPaymentLabel}
                            </button>
                          </form>
                        </>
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
                            {t.orders.confirmPayment}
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
              <div className={`admin-order-bill-actions ${compact.documents}`}>
                <Link
                  href={`/admin/orders/${order.id}/bill`}
                  className="admin-btn secondary admin-btn-sm"
                >
                  {t.orders.compact.confirmation}
                </Link>
                <a
                  href={`/api/admin/orders/${order.id}/bill`}
                  className="admin-btn secondary admin-btn-sm"
                >
                  {t.orders.downloadPdf}
                </a>
              </div>
              {sellerSnapshot ? (
                <div className={compact.seller}>
                  <span>{t.orders.compact.seller}</span>
                  <strong>{sellerDisplayName(sellerSnapshot, locale)}</strong>
                  <span>{t.orders.compact.tax}: {sellerSnapshot.taxCode}</span>
                </div>
              ) : null}
            </div>
          </div>
          <OrderInvoiceSummary
            orderId={order.id}
            staff={staff}
            t={t}
            locale={locale}
            error={invoiceError}
            saved={invoiceSaved === "1"}
          />
        </div>

        <OrderActivityHistory
          events={activityEvents}
          source={order.source}
          title={t.orders.activityHistory}
          empty={t.orders.auditEmpty}
          locale={locale}
        />
      </div>
    </AdminShell>
  );
}
