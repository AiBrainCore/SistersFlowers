"use server";

import { prisma } from "@/lib/db";
import {
  buildWhatsAppUrl,
  makeOrderReference,
  validateCheckout,
  type CheckoutPayload,
  type IssuedVoucherLine,
} from "@/lib/orders";
import { commissionAmount } from "@/lib/addons";
import { upsertBuyerCustomer } from "@/lib/customer-identity";
import { getCurrentCustomer } from "@/lib/customer-session";
import { makeVoucherCode, remitToPartner } from "@/lib/vouchers";
import { suggestProductionDate } from "@/lib/order-production-plan";

export type SubmitOrderResult =
  | {
      ok: true;
      reference: string;
      whatsappUrl: string;
      trackingToken?: string;
      paymentPath?: string;
    }
  | {
      ok: false;
      error: string;
      code?: "price_adjusted" | "delivery_fee_adjusted";
      adjustedItems?: Array<{
        slug: string;
        size?: string | null;
        name: string;
        qty: number;
        previousPrice: number;
        price: number;
      }>;
      subtotal?: number;
      previousDeliveryFee?: number | null;
      deliveryFee?: number | null;
    };

export async function submitOrderAction(
  payload: CheckoutPayload & {
    confirmPriceAdjustments?: boolean;
    confirmDeliveryFee?: boolean;
    expectedSellerId?: string;
  },
): Promise<SubmitOrderResult> {
  const { parseBilling } = await import("@/lib/invoices/billing");
  const billing = parseBilling(payload.billingDetails);
  const { getDictionary } = await import("@/i18n/dictionaries");
  const { isLocale } = await import("@/i18n/config");
  const dictionary = getDictionary(isLocale(payload.locale) ? payload.locale : "vi");
  const billingCopy = dictionary.billing;
  if (!billing.ok) {
    return { ok: false, error: billingCopy.errors[billing.errors[0]] };
  }

  const errors = validateCheckout(payload);
  if (errors.length) {
    return { ok: false, error: `Missing: ${errors.join(", ")}` };
  }

  const fulfillment =
    payload.fulfillment === "pickup" ? "pickup" : "delivery";
  const paymentMethod = (payload.paymentMethod || "vietqr").trim();

  const primaryBranch = payload.citySlug
    ? await prisma.branch.findFirst({
        where: { city: { slug: payload.citySlug }, isPrimary: true },
        select: { id: true, slug: true },
      })
    : null;
  const { sellerAssignmentForBranch } = await import("@/lib/sellers");
  const sellerAssignment = await sellerAssignmentForBranch(primaryBranch?.id);
  if (!sellerAssignment || !payload.expectedSellerId ||
      payload.expectedSellerId !== sellerAssignment.sellerId ||
      sellerAssignment.snapshot.citySlug !== payload.citySlug) {
    return {
      ok: false,
      error: dictionary.seller.orderSellerPending,
    };
  }


  // Online shop: prepaid only. Cash/COD invite no-shows and unpaid bouquets.
  if (paymentMethod === "cod" || paymentMethod === "cash_pickup") {
    return {
      ok: false,
      error: "Online orders require VietQR payment before the studio makes the bouquet",
    };
  }

  const { repriceCheckoutItems } = await import("@/lib/payments/pricing");
  const priced = await repriceCheckoutItems({
    items: payload.items,
    citySlug: payload.citySlug,
  });
  if (!priced.ok) {
    return { ok: false, error: priced.error };
  }

  const adjusted = priced.items.filter((item) => item.priceAdjusted);
  if (adjusted.length && !payload.confirmPriceAdjustments) {
    return {
      ok: false,
      code: "price_adjusted",
      error: "Prices were updated. Please review the new total before paying.",
      subtotal: priced.subtotal,
      adjustedItems: adjusted.map((item) => {
        const prev = payload.items.find(
          (p) =>
            p.slug === item.slug &&
            (p.size || null) === (item.size || null) &&
            p.kind === item.kind,
        );
        return {
          slug: item.slug,
          size: item.size,
          name: item.name,
          qty: item.qty,
          previousPrice: Math.round(prev?.price ?? item.price),
          price: item.price,
        };
      }),
    };
  }

  const reference = makeOrderReference();
  const subtotal = priced.subtotal;

  let v2Quote: {
    distanceMeters: number;
    feeVnd: number;
    pricingVersion: number;
    lat: number;
    lng: number;
    address: string;
  } | null = null;

  const {
    resolveCheckoutDelivery,
    deliveryFeeMismatch,
  } = await import("@/lib/checkout-delivery");

  let serverDelivery: {
    fee: number | null;
    quoteOnly: boolean;
    km: number | null;
  };

  if (fulfillment === "delivery") {
    const { readDeliveryQuote } = await import("@/lib/delivery-engine/quote");
    const { priceDelivery } = await import("@/lib/delivery-engine/pricing");
    const { getDeliveryEngineSettings } = await import(
      "@/lib/delivery-engine/settings"
    );
    const quote = readDeliveryQuote(payload.deliveryQuoteToken);
    const citySlug = payload.citySlug === "dalat" ? "dalat" : "danang";
    if (!quote || quote.citySlug !== citySlug) {
      return {
        ok: false,
        error: "Delivery price is not ready. Choose the address again.",
      };
    }
    const settings = await getDeliveryEngineSettings();
    const pricedFee = priceDelivery({
      distanceMeters: quote.distanceMeters,
      subtotalVnd: subtotal,
      fulfillment: "delivery",
      settings,
    });
    if (!pricedFee.ok || pricedFee.feeVnd == null) {
      return {
        ok: false,
        error: "Delivery price could not be confirmed for this address.",
      };
    }
    v2Quote = {
      distanceMeters: pricedFee.distanceMeters,
      feeVnd: pricedFee.feeVnd,
      pricingVersion: settings.pricingVersion,
      lat: quote.lat,
      lng: quote.lng,
      address: quote.address,
    };
    serverDelivery = {
      fee: pricedFee.feeVnd,
      quoteOnly: false,
      km: Math.round(pricedFee.distanceMeters / 1000),
    };
  } else {
    serverDelivery = await resolveCheckoutDelivery({
      fulfillment,
      citySlug: payload.citySlug,
      deliveryKm: payload.deliveryKm,
      deliveryZoneId: payload.deliveryZoneId,
      subtotal,
    });
  }

  if (
    fulfillment === "delivery" &&
    deliveryFeeMismatch(payload.deliveryFee, serverDelivery) &&
    !payload.confirmDeliveryFee
  ) {
    return {
      ok: false,
      code: "delivery_fee_adjusted",
      error:
        "Delivery fee was updated. Please review the new total before paying.",
      subtotal,
      previousDeliveryFee:
        payload.deliveryFee == null ? null : Math.round(payload.deliveryFee),
      deliveryFee: serverDelivery.fee,
    };
  }

  const needsDeliveryQuote =
    fulfillment === "delivery" &&
    (serverDelivery.quoteOnly || serverDelivery.fee == null);
  const deliveryFee =
    fulfillment === "pickup" ? 0 : needsDeliveryQuote ? null : serverDelivery.fee;

  // Messenger checkout reuses the real shop pricing, order and payment path.
  // Do not reserve/charge before validating the requested production window.
  let ivoryProductionDate: string | undefined;
  const { cookies } = await import("next/headers");
  const { IVORY_ORDER_COOKIE, serviceCopy, minutesOf, localTime, formatLocalTime } = await import("@/features/ivory/service-hours");
  const { ymdInSaigon, addDaysYmd } = await import("@/lib/saigon-date");
  const ivoryContext = payload.citySlug === "danang" && (await cookies()).get(IVORY_ORDER_COOKIE)?.value === "1";
  if (ivoryContext) {
    const copy = serviceCopy[isLocale(payload.locale) ? payload.locale : "vi"];
    try {
      const { getIvoryServiceHours, estimateIvoryOrder } = await import("@/features/ivory/service-hours-server");
      const schedule = await getIvoryServiceHours();
      if (schedule.enabled) {
        const date = payload.deliveryDate?.trim() || "", time = payload.deliveryTime?.trim() || "";
        const now = new Date(), today = ymdInSaigon(now);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || minutesOf(time) == null ||
            date < today || date > addDaysYmd(today,365)) return {ok:false,error:copy.required};
        const requested = localTime(date,time);
        if (!Number.isFinite(requested.getTime()) || ymdInSaigon(requested)!==date) return {ok:false,error:copy.required};
        const effective = {...schedule, deliveryMinutes: schedule.deliveryMinutes + Math.ceil((v2Quote?.distanceMeters ?? 0)/1000*2)};
        const estimate = await estimateIvoryOrder(effective,now,date,priced.items,fulfillment==="delivery");
        if (!estimate) return {ok:false,error:copy.unavailable};
        if (requested > localTime(date,schedule.closesAt)) return {ok:false,error:copy.outside};
        if (requested < estimate.earliest) {
          return {ok:false,error:copy.later.replace("{date}",ymdInSaigon(estimate.earliest)).replace("{time}",formatLocalTime(estimate.earliest))};
        }
        ivoryProductionDate = estimate.productionDate;
      }
    } catch {
      return {ok:false,error:copy.unavailable};
    }
  }

  type ItemCreate = {
    slug: string;
    name: string;
    price: number;
    qty: number;
    image: string;
    kind: string;
    size: string | null;
    note: string | null;
    partnerName: string | null;
    commissionPercent: number | null;
    commissionAmount: number | null;
    voucherCode?: string;
    voucherStatus?: string;
    voucherExpiresAt?: Date;
    remitAmount?: number;
  };

  const itemsData: ItemCreate[] = [];
  const issuedVouchers: IssuedVoucherLine[] = [];

  for (const item of priced.items) {
    const isPartner =
      item.kind === "addon" && item.addonKind === "partner";
    const commissionPercent = item.commissionPercent ?? null;

    if (isPartner) {
      const validityDays = Math.max(1, item.validityDays ?? 90);
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + validityDays);
      const percent = commissionPercent ?? 0;
      const units = Math.max(1, item.qty);

      for (let i = 0; i < units; i++) {
        const code = await makeVoucherCode();
        const commission =
          percent > 0 ? commissionAmount(item.price, percent) : null;
        itemsData.push({
          slug: item.slug,
          name: item.name,
          price: item.price,
          qty: 1,
          image: item.image,
          kind: "partner",
          size: null,
          note: item.note || null,
          partnerName: item.partnerName || null,
          commissionPercent: percent > 0 ? percent : null,
          commissionAmount: commission,
          voucherCode: code,
          voucherStatus: "issued",
          voucherExpiresAt: expiresAt,
          remitAmount: remitToPartner(item.price, percent),
        });
        issuedVouchers.push({
          code,
          name: item.name,
          partnerName: item.partnerName || "",
          faceValue: item.price,
          expiresAt,
        });
      }
      continue;
    }

    const commissionAmountValue =
      commissionPercent != null && commissionPercent > 0
        ? Math.round((item.price * item.qty * commissionPercent) / 100)
        : null;

    itemsData.push({
      slug: item.slug,
      name: item.name,
      price: item.price,
      qty: item.qty,
      image: item.image,
      kind: item.kind === "addon" ? "addon" : "product",
      size: item.size || null,
      note: item.note || null,
      partnerName: item.partnerName || null,
      commissionPercent,
      commissionAmount: commissionAmountValue,
    });
  }

  const pricedPayload = {
    ...payload,
    items: priced.items,
    deliveryFee: deliveryFee ?? undefined,
    deliveryKm: serverDelivery.km ?? payload.deliveryKm,
  };
  const whatsappUrl = buildWhatsAppUrl(reference, pricedPayload, issuedVouchers);
  const feeForTotal = needsDeliveryQuote ? 0 : deliveryFee ?? 0;
  const payableTotal = subtotal + feeForTotal;
  const initialStatus = needsDeliveryQuote
    ? "awaiting_delivery_quote"
    : "new";
  const initialPaymentStatus = needsDeliveryQuote
    ? "unpaid"
    : paymentMethod === "whatsapp"
      ? "unpaid"
      : "pending";

  if (paymentMethod !== "whatsapp") {
    const { isMethodSelectable } = await import("@/lib/payments/catalog");
    const ok = await isMethodSelectable(paymentMethod, payload.citySlug);
    if (!ok) {
      return { ok: false, error: "Selected payment method is not available" };
    }
  }

  const email = payload.email?.trim() || null;
  const loggedIn = await getCurrentCustomer().catch(() => null);
  const customerId = await upsertBuyerCustomer({
    name: payload.customerName.trim(),
    phone: payload.phone.trim(),
    email,
    address: payload.address.trim(),
    preferredLocale: payload.locale,
    knownCustomerId: loggedIn?.id,
  });

  const { makeTrackingToken, createPaymentIntentForOrder } = await import(
    "@/lib/payments/intents"
  );
  const trackingToken = makeTrackingToken();


  if (billing.value.type === "retail") {
    const invoiceConfig = await prisma.sellerInvoiceConfig.findUnique({
      where: { sellerId: sellerAssignment.sellerId },
      select: { allowRetail: true },
    });
    if (invoiceConfig && !invoiceConfig.allowRetail) {
      return { ok: false, error: billingCopy.errors.retail_disabled };
    }
  }

  const { resolveVietnameseItemNames } = await import("@/lib/invoices/item-names");
  const invoiceItems = await resolveVietnameseItemNames(prisma, itemsData);

  // Same city/day sequence as studio (DN/DL-YYMMDD-NNN) so channels share one counter.
  let saleCode: string | null = null;
  if (payload.citySlug || primaryBranch?.slug) {
    const { allocateSaleCode } = await import("@/lib/studio-orders");
    saleCode = await allocateSaleCode(
      payload.citySlug || primaryBranch?.slug || "sf",
    );
  }

  const orderReceivedAt = new Date();
  const order = await prisma.order.create({
    data: {
      createdAt: orderReceivedAt,
      reference,
      saleCode: saleCode || undefined,
      locale: payload.locale,
      ...(ivoryContext ? {acquisitionSource:"facebook", acquisitionSourceDetail:"Ivory Messenger"} : {}),
      customerName: payload.customerName.trim(),
      phone: payload.phone.trim(),
      email,
      customerId: customerId || undefined,
      branchId: primaryBranch?.id || undefined,
      sellerId: sellerAssignment.sellerId,
      sellerSnapshot: sellerAssignment.sellerSnapshot,
      zone:
        fulfillment === "pickup"
          ? `pickup:${payload.citySlug || "studio"}`
          : v2Quote?.address || payload.zone.trim(),
      deliveryKm:
        fulfillment === "pickup"
          ? null
          : (serverDelivery.km ?? payload.deliveryKm ?? null),
      deliveryDistanceMeters: v2Quote?.distanceMeters ?? null,
      deliveryPricingVersion: v2Quote?.pricingVersion ?? null,
      deliveryProvider: v2Quote ? "vietmap" : null,
      deliveryQuotedAt: v2Quote ? new Date() : null,
      deliveryLat: v2Quote?.lat ?? null,
      deliveryLng: v2Quote?.lng ?? null,
      deliveryFee: fulfillment === "pickup" ? 0 : deliveryFee,
      address:
        fulfillment === "pickup"
          ? payload.address.trim() || "Pickup at studio"
          : payload.address.trim(),
      deliveryDate: payload.deliveryDate?.trim() || null,
      deliveryTime: payload.deliveryTime?.trim() || null,
      productionDate: suggestProductionDate({
        createdAt: orderReceivedAt,
        productionDate: ivoryProductionDate,
        deliveryDate: payload.deliveryDate?.trim() || null,
        deliveryTime: payload.deliveryTime?.trim() || null,
      }),
      fulfillment,
      notes: payload.notes?.trim() || null,
      recipientName: payload.recipientName?.trim() || null,
      recipientPhone: payload.recipientPhone?.trim() || null,
      cardMessage: payload.cardMessage?.trim() || null,
      hotelName: payload.hotelName?.trim() || null,
      roomNumber: payload.roomNumber?.trim() || null,
      subtotal,
      deliveryTotal: payableTotal,
      status: initialStatus,
      paymentStatus: initialPaymentStatus,
      paymentMethod,
      trackingToken,
      anonymousSender: Boolean(payload.anonymousSender),
      billingDetails: {
        ...billing.value,
        ...(loggedIn && customerId === loggedIn.id
          ? { enteredByCustomerId: loggedIn.id }
          : {}),
      },
      whatsappUrl,
      items: { create: invoiceItems },
      statusHistory: {
        create: {
          toStatus: initialStatus,
          note: needsDeliveryQuote
            ? `Shop checkout · awaiting delivery quote · ${paymentMethod}`
            : `Shop checkout · ${paymentMethod}`,
          actor: "system",
        },
      },
    },
  });

  let paymentPath: string | undefined;
  if (!needsDeliveryQuote) {
    try {
      const intent = await createPaymentIntentForOrder({
        orderId: order.id,
        orderReference: reference,
        amount: payableTotal,
        method: paymentMethod,
        citySlug: payload.citySlug,
        branchId: primaryBranch?.id,
        locale: payload.locale,
        siteUrl:
          process.env.NEXT_PUBLIC_SITE_URL || process.env.MAIL_PUBLIC_SITE_URL,
      });
      if (intent?.method === "vietqr") {
        paymentPath = `/${payload.locale}/order/pay/${trackingToken}`;
      } else if (intent?.checkoutUrl) {
        paymentPath = intent.checkoutUrl;
      }
    } catch (error) {
      console.error("[orders] payment intent", error);
    }
  } else {
    paymentPath = `/${payload.locale}/order/track/${trackingToken}`;
  }

  try {
    const { notifyOrderEmails } = await import("@/lib/mail/order-notify");
    const productSlugs = Array.from(
      new Set(
        itemsData
          .filter((item) => item.kind === "product")
          .map((item) => item.slug),
      ),
    );
    const skuRows =
      productSlugs.length > 0
        ? await prisma.product.findMany({
            where: { slug: { in: productSlugs } },
            select: { slug: true, sku: true },
          })
        : [];
    const skuBySlug = new Map(skuRows.map((row) => [row.slug, row.sku]));
    await notifyOrderEmails({
      locale:
        payload.locale === "en" ||
        payload.locale === "ru" ||
        payload.locale === "ko" ||
        payload.locale === "zh"
          ? payload.locale
          : "vi",
      reference,
      orderId: order.id,
      sellerName:
        payload.locale === "vi"
          ? sellerAssignment.snapshot.legalNameVi
          : sellerAssignment.snapshot.legalNameEn ||
            sellerAssignment.snapshot.legalNameVi,
      sellerTaxCode: sellerAssignment.snapshot.taxCode,
      payUrl:
        paymentPath?.includes("/order/pay/")
          ? `${(process.env.NEXT_PUBLIC_SITE_URL || process.env.MAIL_PUBLIC_SITE_URL || "https://sistersflowers.vn").replace(/\/$/, "")}${paymentPath}`
          : null,
      customerName: payload.customerName.trim(),
      phone: payload.phone.trim(),
      email,
      address: order.address,
      zone: order.zone,
      citySlug: payload.citySlug?.trim() || null,
      deliveryDate: payload.deliveryDate?.trim() || null,
      deliveryTime: payload.deliveryTime?.trim() || null,
      notes: payload.notes?.trim() || null,
      fulfillment,
      paymentMethod,
      recipientName: payload.recipientName?.trim() || null,
      recipientPhone: payload.recipientPhone?.trim() || null,
      cardMessage: payload.cardMessage?.trim() || null,
      anonymousSender: Boolean(payload.anonymousSender),
      hotelName: payload.hotelName?.trim() || null,
      roomNumber: payload.roomNumber?.trim() || null,
      subtotal,
      deliveryFee: order.deliveryFee,
      deliveryKm: order.deliveryKm,
      deliveryTotal: payableTotal,
      source: "shop",
      paymentStatus: order.paymentStatus,
      depositAmount: order.depositAmount,
      productionDate: order.productionDate,
      workflowStatus: order.status,
      items: itemsData.map((item) => ({
        name: item.name,
        qty: item.qty,
        price: item.price,
        sku:
          skuBySlug.get(item.slug) ||
          (item.kind === "partner" ? item.voucherCode : null) ||
          null,
      })),
    });
  } catch (error) {
    console.error("[orders] email notify failed", error);
  }

  try {
    const { notifyStaffNewOrderPush } = await import("@/lib/staff-push");
    await notifyStaffNewOrderPush({
      orderId: order.id,
      reference,
      saleCode,
      customerName: payload.customerName.trim(),
      citySlug: payload.citySlug?.trim() || null,
      source: "shop",
      fulfillment,
      total: payableTotal,
      deliveryDate: payload.deliveryDate?.trim() || null,
      deliveryTime: payload.deliveryTime?.trim() || null,
    });
  } catch (error) {
    console.error("[orders] staff push failed", error);
  }

  return {
    ok: true,
    reference,
    whatsappUrl,
    trackingToken,
    paymentPath,
  };
}

export type SubmitInquiryResult =
  | { ok: true }
  | { ok: false; error: string };

export async function submitInquiryAction(formData: FormData): Promise<SubmitInquiryResult> {
  const variant = String(formData.get("variant") || "");
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim();
  const phone = String(formData.get("phone") || "").trim() || null;
  const date = String(formData.get("date") || "").trim() || null;
  const message = String(formData.get("message") || "").trim();
  const hotel = String(formData.get("hotel") || "").trim() || null;
  const room = String(formData.get("room") || "").trim() || null;
  const venue = String(formData.get("venue") || "").trim() || null;
  const guests = String(formData.get("guests") || "").trim() || null;
  const citySlug = String(formData.get("citySlug") || "").trim() || null;

  if (!["custom", "wedding", "hotel"].includes(variant)) {
    return { ok: false, error: "invalid variant" };
  }
  if (!name || !email || !message) {
    return { ok: false, error: "missing fields" };
  }

  const inquiry = await prisma.inquiry.create({
    data: {
      variant,
      name,
      email,
      phone,
      date,
      message,
      hotel,
      room,
      venue,
      guests,
      citySlug,
    },
  });

  try {
    const { notifyInquiryEmails } = await import("@/lib/mail/order-notify");
    await notifyInquiryEmails({
      locale: "vi",
      variant,
      name,
      email,
      phone,
      message,
      citySlug,
      date,
      hotel,
      venue,
      inquiryId: inquiry.id,
    });
  } catch (error) {
    console.error("[inquiry] email notify failed", error);
  }

  return { ok: true };
}

/** Preliminary estimate for Ivory's existing checkout; final validation runs again at submission. */
export async function previewIvoryOrderTime(input:{
  date:string;
  pickup:boolean;
  items:Array<Pick<import("@/lib/orders").CheckoutItem,"slug"|"qty"|"size"|"kind">>;
  deliveryQuoteToken?:string;
}):Promise<{date:string;time:string}|null>{
  const {cookies}=await import("next/headers");
  const {IVORY_ORDER_COOKIE,localTime,formatLocalTime}=await import("@/features/ivory/service-hours");
  if((await cookies()).get(IVORY_ORDER_COOKIE)?.value!=="1")return null;
  if(!Array.isArray(input.items)||!input.items.length||input.items.length>50||input.items.some(i=>typeof i.slug!=="string"||i.slug.length>150||!Number.isSafeInteger(i.qty)||i.qty<1||i.qty>100))return null;
  const {ymdInSaigon,addDaysYmd}=await import("@/lib/saigon-date");
  const now=new Date(),today=ymdInSaigon(now),date=input.date||today;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<today||date>addDaysYmd(today,365))return null;
  const day=localTime(date,"07:00");
  if(!Number.isFinite(day.getTime())||ymdInSaigon(day)!==date)return null;
  try{
    const {getIvoryServiceHours,estimateIvoryOrder}=await import("@/features/ivory/service-hours-server");
    const schedule=await getIvoryServiceHours();
    if(!schedule.enabled)return null;
    const {readDeliveryQuote}=await import("@/lib/delivery-engine/quote");
    const quote=readDeliveryQuote(input.deliveryQuoteToken);
    const distance=quote?.citySlug==="danang"?quote.distanceMeters:0;
    const estimate=await estimateIvoryOrder({...schedule,deliveryMinutes:schedule.deliveryMinutes+Math.ceil(distance/1000*2)},now,date,input.items,!input.pickup);
    return estimate?{date:ymdInSaigon(estimate.earliest),time:formatLocalTime(estimate.earliest)}:null;
  }catch{return null;}
}
