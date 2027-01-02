"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatVnd } from "@/data/products";
import { useCart } from "@/context/cart-context";
import { useLocation } from "@/context/location-context";
import type { SellerSnapshot } from "@/lib/sellers";
import { checkoutHref, checkoutContextMatches } from "@/lib/checkout-context";
import { submitOrderAction, previewIvoryOrderTime } from "@/app/actions/orders";
import { DeliveryCalculator } from "@/components/delivery-calculator";
import {
  DeliveryAddressSearch,
  type DeliveryQuoteView,
} from "@/components/delivery-address-search";
import { DeliveryCityBar } from "@/components/delivery-city-bar";
import { CheckoutTracker } from "@/components/analytics-events";
import type { DeliveryConfig, DeliveryZonePublic } from "@/lib/delivery";
import { serviceCopy, serviceSlots, type ServiceHours } from "@/features/ivory/service-hours";
import { ymdInSaigon } from "@/lib/saigon-date";
import { DELIVERY_TIME_SLOTS } from "@/lib/delivery-time-slots";
import {
  clearCheckoutHints,
  readCheckoutHints,
} from "@/lib/checkout-hints";
import { CheckoutBuyerMode } from "@/components/checkout-buyer-mode";
import { InvoiceDetailsFields } from "@/components/invoice-details-fields";
import { billingFromForm, type BillingDetails } from "@/lib/invoices/billing";

export function CheckoutForm({
  locale,
  dictionary,
  citySlug,
  sellerView,
  deliveryConfig,
  zones,
  defaults,
  signedIn = false,
  deliveryV2 = false,
  paymentReady = true,
  savedBilling = [],
  ivoryService,
}: {
  locale: Locale;
  dictionary: Dictionary;
  citySlug: string;
  sellerView: SellerSnapshot | null;
  deliveryConfig: DeliveryConfig;
  zones: DeliveryZonePublic[];
  defaults?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
  };
  signedIn?: boolean;
  deliveryV2?: boolean;
  paymentReady?: boolean;
  ivoryService?: ServiceHours;
  savedBilling?: Array<{ id: string; billing: BillingDetails }>;
}) {
  const router = useRouter();
  const { items, subtotal, clear, hydrated, applyServerPrices } = useCart();
  const { activeCity, pending: cityPending } = useLocation();
  const cityAligned = activeCity.slug === citySlug;
  const checkoutReady = checkoutContextMatches(citySlug, activeCity.slug, sellerView?.citySlug) && !cityPending;
  const [status, setStatus] = useState<"idle" | "sending" | "error">("idle");
  const [error, setError] = useState("");
  const [confirmPrices, setConfirmPrices] = useState(false);
  const [confirmDeliveryFee, setConfirmDeliveryFee] = useState(false);
  const [priceNotice, setPriceNotice] = useState("");
  const [deliveryKm, setDeliveryKm] = useState(zones[0]?.km ?? 12);
  const [deliveryFee, setDeliveryFee] = useState<number | null>(
    deliveryV2 ? null : deliveryConfig.baseFee,
  );
  const [deliveryZone, setDeliveryZone] = useState("");
  const [deliveryZoneId, setDeliveryZoneId] = useState(zones[0]?.id ?? "");
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuoteView | null>(null);
  const [hints, setHints] = useState<{
    hotelName?: string;
    recipientName?: string;
    notes?: string;
  }>({});
  const [hintsReady, setHintsReady] = useState(false);
  const [fulfillment, setFulfillment] = useState<"delivery" | "pickup">(
    "delivery",
  );
  const [ivoryDate,setIvoryDate]=useState("");
  const [ivoryEstimate,setIvoryEstimate]=useState<{date:string;time:string}|null>(null);
  const ivoryLines=useMemo(()=>items.map(({slug,qty,size,type})=>({slug,qty,size,kind:type})),[items]);
  useEffect(()=>{
    if(!ivoryService||!hydrated||!ivoryLines.length)return;
    let cancelled=false;
    const timer=setTimeout(()=>{
      setIvoryEstimate(null);
      void previewIvoryOrderTime({date:ivoryDate,pickup:fulfillment==="pickup",items:ivoryLines,deliveryQuoteToken:deliveryQuote?.token}).then(value=>{
        if(!cancelled)setIvoryEstimate(value);
      }).catch(()=>{});
    },250);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[ivoryService,hydrated,ivoryLines,ivoryDate,fulfillment,deliveryQuote?.token]);
  const [paymentMethod, setPaymentMethod] = useState("vietqr");
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);
  const [payMethods, setPayMethods] = useState<
    Array<{
      id: string;
      nameEn: string;
      nameVi: string;
      selectable: boolean;
      comingSoon: boolean;
    }>
  >([]);
  const paymentCity = citySlug;
  const [paymentRetry, setPaymentRetry] = useState(0);
  const [paymentLoad, setPaymentLoad] = useState<{
    city: string;
    retry: number;
    status: "loading" | "available" | "unavailable" | "error";
  }>({ city: paymentCity, retry: 0, status: "loading" });
  if (paymentLoad.city !== paymentCity || paymentLoad.retry !== paymentRetry) {
    setPaymentLoad({ city: paymentCity, retry: paymentRetry, status: "loading" });
  }
  const paymentLoadStatus =
    paymentLoad.city === paymentCity && paymentLoad.retry === paymentRetry
      ? paymentLoad.status
      : "loading";
  const visiblePayMethods =
    paymentLoadStatus === "available" && paymentReady && checkoutReady ? payMethods : [];

  const hasHandwrittenCard = useMemo(
    () => items.some((item) => item.type === "addon" && item.slug === "handwritten-card"),
    [items],
  );

  useEffect(() => {
    queueMicrotask(() => {
      const saved = readCheckoutHints();
      if (saved) setHints(saved);
      clearCheckoutHints();
      setHintsReady(true);
    });
  }, []);

  useEffect(() => {
    const city = paymentCity;
    let cancelled = false;
    fetch(`/api/payments/methods?city=${encodeURIComponent(city)}`)
      .then((r) => {
        if (!r.ok) throw new Error("payment_methods_load_failed");
        return r.json();
      })
      .then((data) => {
        if (cancelled) return;
        if (!data || !Array.isArray(data.methods)) {
          throw new Error("payment_methods_invalid_response");
        }
        // Storefront: prepaid VietQR only. Cash/COD invite no-shows and unpaid work.
        const methods = (data.methods as typeof payMethods).filter(
          (m) =>
            m.selectable &&
            m.id !== "whatsapp" &&
            m.id !== "cod" &&
            m.id !== "cash_pickup",
        );
        setPayMethods(methods);
        setPaymentLoad({
          city,
          retry: paymentRetry,
          status: methods.length > 0 ? "available" : "unavailable",
        });
        setPaymentMethod((current) => {
          if (methods.some((m) => m.id === current)) return current;
          return (
            methods.find((m) => m.id === "vietqr")?.id ||
            methods[0]?.id ||
            "vietqr"
          );
        });
      })
      .catch(() => {
        if (!cancelled) {
          setPayMethods([]);
          setPaymentMethod("");
          setPaymentLoad({ city, retry: paymentRetry, status: "error" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [paymentCity, paymentRetry]);

  const onDeliveryChange = useCallback(
    (value: {
      km: number;
      fee: number | null;
      zone: string;
      zoneId: string;
    }) => {
      setDeliveryKm(value.km);
      setDeliveryFee(value.fee);
      setDeliveryZone(value.zone);
      setDeliveryZoneId(value.zoneId);
      setConfirmDeliveryFee(false);
    },
    [],
  );

  useEffect(() => {
    if (hydrated && items.length === 0 && status === "idle") {
      router.replace(`/${locale}/shop`);
    }
  }, [hydrated, items.length, locale, router, status]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sellerView || !checkoutReady) {
      setStatus("error");
      setError(dictionary.seller.orderSellerPending);
      return;
    }
    if (deliveryV2 && fulfillment === "delivery" && !deliveryQuote) {
      setStatus("error");
      setError(dictionary.checkout.quotePending);
      return;
    }
    if (!acceptedPolicies) {
      setStatus("error");
      setError(dictionary.checkout.acceptTermsError);
      return;
    }
    setStatus("sending");
    setError("");
    setPriceNotice("");
    const form = new FormData(event.currentTarget);

    const result = await submitOrderAction({
      locale,
      customerName: String(form.get("customerName") || ""),
      phone: String(form.get("phone") || ""),
      email: String(form.get("email") || "") || undefined,
      citySlug,
      expectedSellerId: sellerView.sellerId,
      zone: deliveryZone || String(form.get("deliveryZone") || ""),
      deliveryKm: fulfillment === "pickup" ? undefined : deliveryKm,
      deliveryFee: fulfillment === "pickup" ? 0 : deliveryFee ?? undefined,
      deliveryZoneId:
        fulfillment === "pickup" ? undefined : deliveryZoneId || undefined,
      deliveryQuoteToken:
        fulfillment === "delivery" && deliveryV2
          ? deliveryQuote?.token
          : undefined,
      address: String(form.get("address") || ""),
      deliveryDate: String(form.get("deliveryDate") || "") || undefined,
      deliveryTime: String(form.get("deliveryTime") || "") || undefined,
      notes: String(form.get("notes") || "") || undefined,
      cardMessage: String(form.get("cardMessage") || "") || undefined,
      recipientName: String(form.get("recipientName") || "") || undefined,
      recipientPhone: String(form.get("recipientPhone") || "") || undefined,
      fulfillment,
      paymentMethod,
      anonymousSender: form.get("anonymousSender") === "on",
      billingDetails: billingFromForm(form),
      confirmPriceAdjustments: confirmPrices,
      confirmDeliveryFee,
      items: items.map((item) => ({
        slug: item.slug,
        name: item.name,
        price: item.price,
        qty: item.qty,
        image: item.image,
        kind: item.type,
        size: item.size,
        note: item.note,
        addonKind: item.addonKind,
        partnerName: item.partnerName,
        commissionPercent: item.commissionPercent,
        validityDays: item.validityDays,
      })),
    });

    if (!result.ok) {
      if (result.code === "price_adjusted" && result.adjustedItems?.length) {
        applyServerPrices(result.adjustedItems);
        setConfirmPrices(true);
        setPriceNotice(
          dictionary.checkout.priceUpdated ||
            "Prices were updated. Review the new total, then place the order again to confirm.",
        );
        setStatus("idle");
        return;
      }
      if (result.code === "delivery_fee_adjusted") {
        setDeliveryFee(
          result.deliveryFee === undefined ? null : result.deliveryFee,
        );
        setConfirmDeliveryFee(true);
        setPriceNotice(
          dictionary.checkout.deliveryFeeUpdated ||
            dictionary.checkout.priceUpdated ||
            "Delivery fee was updated. Review the new total, then place the order again to confirm.",
        );
        setStatus("idle");
        return;
      }
      setStatus("error");
      setError(result.error);
      return;
    }

    clear();
    if (result.paymentPath?.startsWith("http")) {
      window.location.href = result.paymentPath;
      return;
    }
    if (result.paymentPath?.startsWith("/")) {
      router.push(result.paymentPath);
      return;
    }
    const params = new URLSearchParams({
      ref: result.reference,
      wa: result.whatsappUrl,
    });
    if (result.trackingToken) params.set("track", result.trackingToken);
    router.push(`/${locale}/checkout/success?${params.toString()}`);
  }

  if (!hydrated || !hintsReady || items.length === 0) {
    return (
      <p className="text-sm text-moss">{dictionary.checkout.redirecting}</p>
    );
  }

  if (!cityAligned || cityPending || !sellerView || !checkoutReady) {
    return (
      <div role="status" className="max-w-xl rounded-2xl border border-forest/10 bg-white/70 px-4 py-3 text-sm leading-6 text-forest">
        <p>{cityPending ? dictionary.checkout.redirecting : dictionary.seller.orderSellerPending}</p>
        {!cityPending ? <DeliveryCityBar locale={locale} dictionary={dictionary} /> : null}
        {!cityPending && !cityAligned ? (
          <a className="mt-2 inline-block underline" href={checkoutHref(locale, activeCity.slug)}>
            {dictionary.checkout.paymentMethodsRetry}
          </a>
        ) : null}
      </div>
    );
  }

  const effectiveFee =
    fulfillment === "pickup" ? 0 : deliveryV2 && !deliveryQuote ? null : deliveryFee;
  const grandTotal = subtotal + (effectiveFee ?? 0);
  const shippingReady =
    fulfillment === "pickup" || Boolean(deliveryQuote) || (!deliveryV2 && deliveryFee != null);

  const submitLabel =
    status === "sending"
      ? dictionary.checkout.sending
      : confirmPrices || confirmDeliveryFee
        ? dictionary.checkout.confirmUpdatedPrice || dictionary.checkout.submit
        : dictionary.checkout.submit;

  return (
    <div className="grid gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-start">
      <div className="max-w-xl rounded-2xl border border-forest/10 bg-white/70 px-4 py-3 text-sm leading-6 text-forest lg:col-span-2">
        <p className="text-[11px] tracking-[0.16em] text-moss uppercase">{dictionary.seller.orderSeller}</p>
        <p className="mt-1 font-medium">{locale === "vi" ? sellerView.legalNameVi : sellerView.legalNameEn || sellerView.legalNameVi}</p>
        <p className="text-moss">{dictionary.seller.taxCode}: {sellerView.taxCode}</p>
        <p className="text-moss">{locale === "vi" ? sellerView.addressVi : sellerView.addressEn || sellerView.addressVi}</p>
      </div>
      <CheckoutTracker
        locale={locale}
        value={grandTotal}
        items={items}
        fulfillment={fulfillment}
        paymentMethod={paymentMethod}
        shippingReady={shippingReady}
      />
      <form
        id="checkout-form"
        onSubmit={onSubmit}
        className="grid gap-5"
      >
        <DeliveryCityBar locale={locale} dictionary={dictionary} />

        <CheckoutBuyerMode
          locale={locale}
          dictionary={dictionary}
          signedIn={signedIn}
        />

        <fieldset className="grid gap-2">
          <legend className="text-[11px] tracking-[0.16em] text-moss uppercase">
            {dictionary.checkout.fulfillment}
          </legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["delivery", dictionary.checkout.fulfillmentDelivery],
                ["pickup", dictionary.checkout.fulfillmentPickup],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFulfillment(id)}
                className={`min-h-11 rounded-full border px-4 text-sm transition ${
                  fulfillment === id
                    ? "border-citrus bg-citrus text-white"
                    : "border-forest/15 bg-white text-forest"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <Field
          label={dictionary.checkout.name}
          name="customerName"
          required
          defaultValue={defaults?.name}
        />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <Field
            label={dictionary.checkout.phone}
            name="phone"
            required
            defaultValue={defaults?.phone}
          />
          <Field
            label={dictionary.checkout.email}
            name="email"
            type="email"
            required
            defaultValue={defaults?.email}
          />
        </div>
        {fulfillment === "delivery" ? (
          <>
            {deliveryV2 ? (
              <DeliveryAddressSearch
                locale={locale}
                dictionary={dictionary}
                citySlug={activeCity?.slug || citySlug}
                subtotal={subtotal}
                onQuote={(quote) => {
                  setDeliveryQuote(quote);
                  setDeliveryFee(quote ? quote.feeVnd : null);
                  setDeliveryKm(quote ? quote.distanceMeters / 1000 : 0);
                  setDeliveryZone(quote?.display || "");
                  setConfirmDeliveryFee(false);
                }}
              />
            ) : (
              <>
                <DeliveryCalculator
                  key={`${citySlug}-zones`}
                  locale={locale}
                  dictionary={dictionary}
                  config={deliveryConfig}
                  zones={zones}
                  compact
                  citySlug={activeCity?.slug || citySlug}
                  onChange={onDeliveryChange}
                />
                <Field
                  key="address-delivery"
                  label={dictionary.checkout.address}
                  name="address"
                  required
                  defaultValue={
                    hints.hotelName || defaults?.address || undefined
                  }
                />
              </>
            )}
          </>
        ) : (
          <Field
            key="address-pickup"
            label={dictionary.checkout.address}
            name="address"
            defaultValue="Pickup at studio"
          />
        )}
        {ivoryService ? <p className="rounded-xl bg-rose/10 p-3 text-sm text-forest" role="note">{serviceCopy[locale].checkout}{ivoryEstimate?<strong className="mt-1 block" aria-live="polite">{serviceCopy[locale].later.replace("{date}",ivoryEstimate.date).replace("{time}",ivoryEstimate.time)}</strong>:null}</p> : null}
        <div className="grid grid-cols-2 gap-2 sm:gap-4">
          <label className="block min-w-0">
            <span className="text-[11px] tracking-[0.16em] text-moss uppercase">
              {dictionary.checkout.date}
            </span>
            <input
              name="deliveryDate"
              type="date"
              required={Boolean(ivoryService)}
              min={ivoryService ? ymdInSaigon() : undefined}
              onChange={ivoryService ? e=>{setIvoryDate(e.target.value);setIvoryEstimate(null);} : undefined}
              className="mt-2 box-border min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-forest/15 bg-white/70 px-2.5 py-2.5 text-sm outline-none focus:border-rose sm:rounded-full sm:px-4 sm:py-3"
            />
          </label>
          <label className="block min-w-0">
            <span className="text-[11px] tracking-[0.16em] text-moss uppercase">
              {dictionary.checkout.time}
            </span>
            <select
              name="deliveryTime"
              required={Boolean(ivoryService)}
              defaultValue=""
              className="mt-2 box-border min-h-11 w-full min-w-0 max-w-full rounded-2xl border border-forest/15 bg-white/70 px-2.5 py-2.5 text-sm outline-none focus:border-rose sm:rounded-full sm:px-4 sm:py-3"
            >
              <option value="">{dictionary.checkout.timeAny}</option>
              {(ivoryService ? serviceSlots(ivoryService) : DELIVERY_TIME_SLOTS).map((slot) => (
                <option key={slot} value={slot} disabled={Boolean(ivoryService&&ivoryEstimate&&ivoryDate&&(ivoryDate<ivoryEstimate.date||(ivoryDate===ivoryEstimate.date&&slot<ivoryEstimate.time)))}>
                  {slot}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Field
          label={dictionary.checkout.recipient}
          name="recipientName"
          defaultValue={hints.recipientName}
        />
        <Field
          label={dictionary.checkout.recipientPhone}
          name="recipientPhone"
        />
        <label className="flex min-h-11 items-center gap-2 text-sm text-forest">
          <input type="checkbox" name="anonymousSender" className="h-4 w-4" />
          {dictionary.checkout.anonymousSender}
        </label>
        <label className="block">
          <span className="text-[11px] tracking-[0.16em] text-moss uppercase">
            {dictionary.checkout.notes}
          </span>
          <textarea
            name="notes"
            rows={3}
            defaultValue={hints.notes}
            placeholder={dictionary.checkout.notesPlaceholder}
            className="mt-2 w-full rounded-2xl border border-forest/15 bg-white/70 px-4 py-3 text-sm outline-none focus:border-rose"
          />
        </label>

        {hasHandwrittenCard ? (
          <label className="block">
            <span className="text-[11px] tracking-[0.16em] text-moss uppercase">
              {dictionary.checkout.cardMessage}
            </span>
            <textarea
              name="cardMessage"
              rows={3}
              placeholder={dictionary.checkout.cardMessagePlaceholder}
              className="mt-2 w-full rounded-2xl border border-forest/15 bg-white/70 px-4 py-3 text-sm outline-none focus:border-rose"
            />
          </label>
        ) : null}

        <InvoiceDetailsFields
          copy={dictionary.billing}
          locale={locale}
          saved={savedBilling}
          deliveryAddress={fulfillment === "delivery" ? deliveryQuote?.display : undefined}
          canCopyAddress={fulfillment === "delivery"}
        />

        <fieldset className="grid gap-2">
          <legend className="text-[11px] tracking-[0.16em] text-moss uppercase">
            {dictionary.checkout.paymentMethod}
          </legend>
          <div className="grid gap-2">
            {paymentLoadStatus === "loading" ? (
              <p role="status" className="mt-2 flex min-h-11 items-center text-sm leading-6 text-moss">
                {dictionary.checkout.paymentMethodsLoading}
              </p>
            ) : paymentLoadStatus === "error" ? (
              <div role="alert" className="mt-2 grid justify-items-start gap-2 text-sm leading-6 text-moss">
                <p>{dictionary.checkout.paymentMethodsError}</p>
                <button
                  type="button"
                  onClick={() => setPaymentRetry((retry) => retry + 1)}
                  className="min-h-11 rounded-full border border-forest/15 bg-white px-4 text-sm text-forest"
                >
                  {dictionary.checkout.paymentMethodsRetry}
                </button>
              </div>
            ) : !paymentReady || paymentLoadStatus === "unavailable" ? (
              <p className="mt-2 text-sm leading-6 text-moss">
                {dictionary.checkout.paymentUnavailable}
              </p>
            ) : null}
            {visiblePayMethods.map((m) => {
              const label = locale === "vi" ? m.nameVi : m.nameEn;
              const disabled = !m.selectable;
              return (
                <label
                  key={m.id}
                  className={`flex min-h-11 items-center gap-3 rounded-2xl border px-3 text-sm ${
                    disabled
                      ? "border-forest/10 bg-cream/40 text-moss/70"
                      : paymentMethod === m.id
                        ? "border-citrus/50 bg-citrus/8 text-forest"
                        : "border-forest/15 bg-white text-forest"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethodUi"
                    disabled={disabled}
                    checked={paymentMethod === m.id}
                    onChange={() => setPaymentMethod(m.id)}
                  />
                  <span className="flex-1">{label}</span>
                  {m.comingSoon || disabled ? (
                    <span className="text-[10px] tracking-wide uppercase">
                      {dictionary.payments.comingSoon}
                    </span>
                  ) : null}
                </label>
              );
            })}
          </div>
        </fieldset>

        {priceNotice ? (
          <p className="text-sm text-citrus lg:hidden">{priceNotice}</p>
        ) : null}
        {error ? <p className="text-sm text-rose lg:hidden">{error}</p> : null}
      </form>

      <aside className="h-fit rounded-3xl bg-cream/70 p-6 lg:sticky lg:top-24">
        <h2 className="serif text-2xl">{dictionary.checkout.summary}</h2>
        <ul className="mt-6 space-y-4">
          {items.map((item) => (
            <li key={item.key} className="flex gap-3">
              <div className="relative h-16 w-12 overflow-hidden rounded-sm bg-cream">
                {item.image ? (
                  <Image src={item.image} alt="" fill className="object-cover" sizes="48px" />
                ) : null}
              </div>
              <div className="flex-1 text-sm">
                <p className="serif text-lg leading-tight">{item.name}</p>
                {item.sku ? (
                  <p className="mt-0.5 text-[11px] tracking-[0.08em] text-moss/80">
                    {dictionary.product.skuLabel}{" "}
                    <span className="font-medium tracking-[0.04em] text-forest">
                      {item.sku}
                    </span>
                  </p>
                ) : null}
                {item.note ? (
                  <p className="text-xs text-moss italic">“{item.note}”</p>
                ) : null}
                <p className="text-moss">
                  {item.qty} × {formatVnd(item.price, locale)}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-6 space-y-2 border-t border-forest/10 pt-4 text-sm">
          <div className="flex justify-between">
            <span>{dictionary.cart.total}</span>
            <span>{formatVnd(subtotal, locale)}</span>
          </div>
          <div className="flex justify-between text-moss">
            <span>
              {dictionary.delivery.feeLabel}
              {fulfillment === "delivery" && deliveryKm
                ? ` · ${deliveryKm} km`
                : ""}
            </span>
            <span>
              {fulfillment === "pickup"
                ? formatVnd(0, locale)
                : effectiveFee === null
                  ? deliveryV2
                    ? dictionary.checkout.quotePending
                    : dictionary.delivery.quoted
                  : formatVnd(effectiveFee, locale)}
            </span>
          </div>
          <div className="flex items-center justify-between pt-2">
            <span>{dictionary.checkout.grandTotal}</span>
            <span className="serif text-2xl">
              {fulfillment === "delivery" && effectiveFee === null
                ? formatVnd(subtotal, locale) + "+"
                : formatVnd(grandTotal, locale)}
            </span>
          </div>
        </div>
        <p className="mt-4 text-xs leading-6 text-moss">
          {paymentLoadStatus === "loading"
            ? dictionary.checkout.paymentMethodsLoading
            : paymentLoadStatus === "error"
              ? dictionary.checkout.paymentMethodsError
              : paymentReady && paymentLoadStatus === "available"
                ? dictionary.checkout.payNote
                : dictionary.checkout.payNoteNoPayment}
        </p>
        <label className="mt-4 flex items-start gap-3 text-xs leading-6 text-forest/85">
          <input
            type="checkbox"
            name="acceptPolicies"
            checked={acceptedPolicies}
            onChange={(e) => setAcceptedPolicies(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 rounded border-forest/30 text-citrus focus:ring-citrus"
            required
          />
          <span>
            {dictionary.checkout.acceptTerms}{" "}
            <Link
              href={`/${locale}/terms`}
              className="underline decoration-citrus/40 underline-offset-2 hover:text-citrus"
            >
              {dictionary.nav.terms}
            </Link>
            {", "}
            <Link
              href={`/${locale}/privacy`}
              className="underline decoration-citrus/40 underline-offset-2 hover:text-citrus"
            >
              {dictionary.nav.privacy}
            </Link>
            {", "}
            <Link
              href={`/${locale}/payment-policy`}
              className="underline decoration-citrus/40 underline-offset-2 hover:text-citrus"
            >
              {dictionary.nav.paymentPolicy}
            </Link>
            {", "}
            <Link
              href={`/${locale}/return-policy`}
              className="underline decoration-citrus/40 underline-offset-2 hover:text-citrus"
            >
              {dictionary.nav.returnPolicy}
            </Link>
            .
          </span>
        </label>
        {priceNotice ? (
          <p className="mt-3 hidden text-sm text-citrus lg:block">{priceNotice}</p>
        ) : null}
        {error ? <p className="mt-3 hidden text-sm text-rose lg:block">{error}</p> : null}
        <button
          type="submit"
          form="checkout-form"
          disabled={status === "sending" || !checkoutReady || !acceptedPolicies || !paymentReady || visiblePayMethods.length === 0}
          className="mt-5 w-full rounded-full bg-citrus px-8 py-3 text-[12px] tracking-[0.18em] text-ivory uppercase transition hover:bg-citrus/90 disabled:opacity-60"
        >
          {submitLabel}
        </button>
        <Link
          href={`/${locale}/shop`}
          className="mt-4 inline-block border-b border-forest pb-0.5 text-[11px] tracking-[0.14em] uppercase"
        >
          {dictionary.checkout.backShop}
        </Link>
      </aside>
    </div>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <label className="block">
      <span className="text-[11px] tracking-[0.16em] text-moss uppercase">
        {label}
      </span>
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        className="mt-2 min-h-11 w-full rounded-full border border-forest/15 bg-white/70 px-4 py-3 text-sm outline-none focus:border-rose"
      />
    </label>
  );
}
