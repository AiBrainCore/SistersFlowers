import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { BRAND } from "@/lib/brand";
import { formatVnd } from "@/data/products";
import { prisma } from "@/lib/db";
import { PurchaseTracker } from "@/components/analytics-events";
import { GoogleCustomerReviewsOptIn } from "@/components/google-customer-reviews-opt-in";
import { analyticsItemsForOrder } from "@/lib/analytics-order";
import { googleCustomerReviewsOptIn } from "@/lib/google-customer-reviews";
import {
  STUDIO_CONTACTS,
  studioWhatsAppDigits,
  studioZaloUrl,
} from "@/lib/studio-contacts";

export const dynamic = "force-dynamic";

export default async function CheckoutSuccessPage({
  params,
  searchParams,
}: PageProps<"/[locale]/checkout/success">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t } = await getStorefrontDictionary(locale);
  const query = await searchParams;
  const reference = typeof query.ref === "string" ? query.ref : "";
  const whatsapp = typeof query.wa === "string" ? query.wa : "";
  const trackToken = typeof query.track === "string" ? query.track : "";

  const order =
    reference.length > 0
      ? await prisma.order.findFirst({
          where: { reference },
          include: { branch: { include: { city: true } }, items: true },
        })
      : null;

  const citySlug = order?.branch?.city.slug || null;
  const { parseSellerSnapshot } = await import("@/lib/sellers");
  const sellerSlug = parseSellerSnapshot(order?.sellerSnapshot)?.slug;
  const purchaseItems = order ? await analyticsItemsForOrder(order.items) : [];
  const gcrOptIn = order
    ? googleCustomerReviewsOptIn({
        source: order.source,
        status: order.status,
        reference: order.reference,
        email: order.email,
        deliveryDate: order.deliveryDate,
        locale,
        trackingToken: order.trackingToken,
        presentedToken: trackToken,
        itemSlugs: order.items.map((item) => item.slug),
      })
    : null;
  const studio =
    STUDIO_CONTACTS.find((s) => s.slug === citySlug) || STUDIO_CONTACTS[0]!;
  const zaloUrl = studioZaloUrl(studio);
  const waUrl =
    whatsapp ||
    `https://wa.me/${studioWhatsAppDigits(studio)}`;

  const vouchers =
    reference.length > 0
      ? await prisma.orderItem.findMany({
          where: {
            voucherCode: { not: null },
            order: { reference },
          },
          orderBy: { id: "asc" },
        })
      : [];

  return (
    <div className="mx-auto max-w-2xl px-5 py-24 text-center">
      {gcrOptIn ? <GoogleCustomerReviewsOptIn optIn={gcrOptIn} /> : null}
      {order ? (
        <PurchaseTracker
          paid={order.paymentStatus === "paid"}
          source={order.source}
          locale={locale}
          city={citySlug || undefined}
          sellerId={sellerSlug}
          transactionId={order.reference}
          value={order.deliveryTotal}
          items={purchaseItems}
        />
      ) : null}
      <Image
        src={BRAND.wordmarkStackedBlack}
        alt={BRAND.name}
        width={180}
        height={110}
        className="mx-auto h-16 w-auto"
        priority
      />
      <h1 className="serif mt-6 text-5xl text-forest">{t.checkout.successTitle}</h1>
      {reference ? (
        <p className="mt-4 text-sm tracking-[0.12em] text-moss uppercase">
          {t.checkout.reference}: {reference}
        </p>
      ) : null}
      <p className="mx-auto mt-6 max-w-md text-sm leading-7 text-moss">
        {t.checkout.successBody}
      </p>

      {vouchers.length > 0 ? (
        <div className="mx-auto mt-10 max-w-md rounded-3xl border border-forest/10 bg-white/55 px-6 py-6 text-left">
          <p className="text-[11px] tracking-[0.18em] text-rose uppercase">
            {t.checkout.vouchersTitle}
          </p>
          <p className="mt-2 text-sm leading-6 text-moss">
            {t.checkout.vouchersHint}
          </p>
          <ul className="mt-4 space-y-3">
            {vouchers.map((item) => (
              <li
                key={item.id}
                className="rounded-2xl border border-forest/10 bg-cream/40 px-4 py-3"
              >
                <p className="font-mono text-lg tracking-wide text-forest">
                  {item.voucherCode}
                </p>
                <p className="mt-1 text-sm text-forest">{item.name}</p>
                {item.partnerName ? (
                  <p className="text-xs text-moss">{item.partnerName}</p>
                ) : null}
                <p className="mt-1 text-sm text-forest">
                  {formatVnd(item.price, locale)}
                </p>
                {item.voucherExpiresAt ? (
                  <p className="mt-1 text-xs text-moss">
                    {t.checkout.voucherUntil}{" "}
                    {item.voucherExpiresAt.toISOString().slice(0, 10)}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-moss">{t.checkout.vouchersHint}</p>
        </div>
      ) : null}

      <p className="mt-10 text-[11px] tracking-[0.18em] text-moss uppercase">
        {t.checkout.contactStudio}
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        <a
          href={zaloUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-citrus px-8 py-3 text-[12px] tracking-[0.18em] text-white uppercase"
        >
          {t.checkout.openZalo}
        </a>
        <a
          href={waUrl}
          target="_blank"
          rel="noreferrer"
          className="rounded-full bg-forest px-8 py-3 text-[12px] tracking-[0.18em] text-ivory uppercase"
        >
          {t.checkout.openWhatsapp}
        </a>
        {trackToken &&
        order &&
        order.paymentStatus !== "paid" &&
        order.status !== "awaiting_delivery_quote" ? (
          <Link
            href={`/${locale}/order/pay/${trackToken}`}
            className="rounded-full bg-citrus px-8 py-3 text-[12px] tracking-[0.18em] text-white uppercase"
          >
            {t.payments.payTitle}
          </Link>
        ) : null}
        {trackToken ? (
          <Link
            href={`/${locale}/order/track/${trackToken}`}
            className="rounded-full border border-forest/25 px-8 py-3 text-[12px] tracking-[0.18em] uppercase"
          >
            {t.payments.trackTitle}
          </Link>
        ) : null}
        <Link
          href={`/${locale}/shop`}
          className="rounded-full border border-forest/25 px-8 py-3 text-[12px] tracking-[0.18em] uppercase"
        >
          {t.checkout.backShop}
        </Link>
      </div>
    </div>
  );
}
