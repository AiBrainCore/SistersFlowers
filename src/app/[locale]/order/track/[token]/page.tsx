import { visiblePaymentIntents } from "@/lib/payments/studio-intents";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { prisma } from "@/lib/db";
import { formatVnd } from "@/data/products";
import { PurchaseTracker } from "@/components/analytics-events";
import { analyticsItemsForOrder } from "@/lib/analytics-order";
import { GoogleCustomerReviewsOptIn } from "@/components/google-customer-reviews-opt-in";
import { googleCustomerReviewsOptIn } from "@/lib/google-customer-reviews";

export const dynamic = "force-dynamic";

const CUSTOMER_STATUS_LABEL: Record<
  string,
  { en: string; vi: string; ru: string; ko: string; zh: string }
> = {
  new: {
    en: "Received",
    vi: "Đã nhận",
    ru: "Получен",
    ko: "접수됨",
    zh: "已收到",
  },
  awaiting_delivery_quote: {
    en: "Waiting for delivery quote",
    vi: "Đang chờ báo giá giao hàng",
    ru: "Ожидание расчёта доставки",
    ko: "배송 견적 대기",
    zh: "等待配送报价",
  },
  awaiting_payment: {
    en: "Awaiting payment",
    vi: "Chờ thanh toán",
    ru: "Ожидание оплаты",
    ko: "결제 대기",
    zh: "等待付款",
  },
  confirmed: {
    en: "Accepted by studio",
    vi: "Studio đã nhận",
    ru: "Принято студией",
    ko: "스튜디오 수락",
    zh: "工作室已接单",
  },
  preparing: {
    en: "Preparing",
    vi: "Đang chuẩn bị",
    ru: "Готовится",
    ko: "준비 중",
    zh: "准备中",
  },
  making: {
    en: "Preparing",
    vi: "Đang làm",
    ru: "В работе",
    ko: "제작 중",
    zh: "制作中",
  },
  ready: {
    en: "Ready",
    vi: "Sẵn sàng",
    ru: "Готово",
    ko: "준비 완료",
    zh: "已就绪",
  },
  ready_for_pickup: {
    en: "Ready for pickup",
    vi: "Sẵn sàng nhận",
    ru: "Готово к самовывозу",
    ko: "픽업 준비 완료",
    zh: "可自取",
  },
  ready_for_dispatch: {
    en: "Ready for delivery",
    vi: "Sẵn sàng giao",
    ru: "Готово к доставке",
    ko: "배송 준비 완료",
    zh: "待配送",
  },
  out_for_delivery: {
    en: "Out for delivery",
    vi: "Đang giao",
    ru: "В доставке",
    ko: "배송 중",
    zh: "配送中",
  },
  dispatched: {
    en: "Out for delivery",
    vi: "Đang giao",
    ru: "В доставке",
    ko: "배송 중",
    zh: "配送中",
  },
  delivered: {
    en: "Delivered",
    vi: "Đã giao",
    ru: "Доставлено",
    ko: "배송 완료",
    zh: "已送达",
  },
  completed: {
    en: "Completed",
    vi: "Hoàn tất",
    ru: "Завершено",
    ko: "완료",
    zh: "已完成",
  },
  cancelled: {
    en: "Cancelled",
    vi: "Đã hủy",
    ru: "Отменено",
    ko: "취소됨",
    zh: "已取消",
  },
  exception: {
    en: "Needs attention",
    vi: "Cần xử lý",
    ru: "Требует внимания",
    ko: "확인 필요",
    zh: "需处理",
  },
};

export default async function OrderTrackPage({
  params,
}: {
  params: Promise<{ locale: string; token: string }>;
}) {
  const { locale: rawLocale, token } = await params;
  if (!isLocale(rawLocale) || !token) notFound();
  const locale = rawLocale;
  const { dictionary: t } = await getStorefrontDictionary(locale);

  const order = await prisma.order.findFirst({
    where: { trackingToken: token },
    include: {
      items: true,
      paymentIntents: { orderBy: { createdAt: "desc" }, take: 12 },
      branch: { include: { city: true } },
    },
  });
  if (!order) notFound();

  const statusMap = CUSTOMER_STATUS_LABEL[order.status];
  const statusLabel =
    (statusMap &&
      (statusMap[locale as keyof typeof statusMap] || statusMap.en)) ||
    order.status;
  const payLabel =
    order.paymentStatus === "paid"
      ? t.payments.paid
      : order.paymentStatus === "pending"
        ? t.payments.awaiting
        : order.paymentStatus;

  const showRecipient = !order.anonymousSender;
  const purchaseItems = await analyticsItemsForOrder(order.items);
  const gcrOptIn = googleCustomerReviewsOptIn({
    source: order.source,
    status: order.status,
    reference: order.reference,
    email: order.email,
    deliveryDate: order.deliveryDate,
    locale,
    trackingToken: order.trackingToken,
    presentedToken: token,
    itemSlugs: order.items.map((item) => item.slug),
  });
  const { parseSellerSnapshot } = await import("@/lib/sellers");
  const sellerSlug = parseSellerSnapshot(order.sellerSnapshot)?.slug;

  return (
    <div className="mx-auto max-w-lg px-5 py-16">
      {gcrOptIn ? <GoogleCustomerReviewsOptIn optIn={gcrOptIn} /> : null}
      <PurchaseTracker
        paid={order.paymentStatus === "paid"}
        source={order.source}
        locale={locale}
        city={order.branch?.city.slug}
        sellerId={sellerSlug}
        transactionId={order.reference}
        value={order.deliveryTotal}
        items={purchaseItems}
      />
      <p className="text-[11px] tracking-[0.28em] text-rose uppercase">
        {order.reference}
      </p>
      <h1 className="serif mt-3 text-4xl text-forest">{t.payments.trackTitle}</h1>

      <div className="mt-8 grid gap-4">
        <div className="rounded-2xl border border-forest/10 bg-white/80 px-4 py-3">
          <p className="text-[11px] tracking-[0.14em] text-moss uppercase">
            {t.payments.trackPay}
          </p>
          <p className="mt-1 text-sm font-medium text-forest">{payLabel}</p>
          <p className="mt-1 text-sm text-citrus">
            {formatVnd(order.deliveryTotal, locale)}
          </p>
        </div>
        <div className="rounded-2xl border border-forest/10 bg-white/80 px-4 py-3">
          <p className="text-[11px] tracking-[0.14em] text-moss uppercase">
            {t.payments.trackFulfillment}
          </p>
          <p className="mt-1 text-sm font-medium text-forest">{statusLabel}</p>
          <p className="mt-1 text-xs text-moss">
            {order.fulfillment === "pickup" ? "Pickup" : "Delivery"}
            {order.deliveryDate ? ` · ${order.deliveryDate}` : ""}
            {order.deliveryTime ? ` · ${order.deliveryTime}` : ""}
          </p>
        </div>
      </div>

      <ul className="mt-8 grid gap-2 text-sm text-forest">
        {order.items.map((item) => (
          <li key={item.id}>
            {item.qty}× {item.name}
          </li>
        ))}
      </ul>

      {showRecipient && order.recipientName ? (
        <p className="mt-6 text-sm text-moss">
          Recipient: {order.recipientName}
        </p>
      ) : null}

      <div className="mt-10 flex flex-wrap gap-3">
        {visiblePaymentIntents(order, order.paymentIntents).some(
          (intent) => intent.method === "vietqr",
        ) ? (
          <Link
            href={`/${locale}/order/pay/${token}`}
            className="inline-flex min-h-11 items-center rounded-full bg-citrus px-5 text-sm text-white"
          >
            {t.payments.payTitle}
          </Link>
        ) : null}
        <Link
          href={`/${locale}/shop`}
          className="inline-flex min-h-11 items-center rounded-full border border-forest/15 px-5 text-sm text-forest"
        >
          {t.nav.shop}
        </Link>
      </div>
    </div>
  );
}
