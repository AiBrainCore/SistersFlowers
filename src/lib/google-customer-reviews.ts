import type { Locale } from "@/i18n/config";
import { isCheckoutTestProductSlug } from "@/lib/checkout-test-product";
import { parseYmd } from "@/lib/saigon-date";

/**
 * Merchant Center account already documented for sistersflowers.vn.
 * One website account covers Da Nang and Da Lat online orders.
 */
export const GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID = 5905263409;

export type GoogleCustomerReviewsOptIn = {
  merchantId: number;
  orderId: string;
  email: string;
  deliveryCountry: "VN";
  estimatedDeliveryDate: string;
  /** Google's opt-in language list has no Vietnamese or Korean. */
  lang: "en" | "ru" | "zh-CN" | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function googleCustomerReviewsLang(
  locale: string,
): GoogleCustomerReviewsOptIn["lang"] {
  if (locale === "en") return "en";
  if (locale === "ru") return "ru";
  if (locale === "zh") return "zh-CN";
  return null;
}

export function googleCustomerReviewsOptIn(input: {
  source: string;
  status: string;
  reference: string;
  email: string | null | undefined;
  deliveryDate: string | null | undefined;
  locale: Locale | string;
  trackingToken: string | null | undefined;
  presentedToken: string | null | undefined;
  itemSlugs: string[];
}): GoogleCustomerReviewsOptIn | null {
  if (input.source !== "shop") return null;
  if (input.status === "cancelled") return null;

  const token = (input.trackingToken || "").trim();
  const presented = (input.presentedToken || "").trim();
  if (!token || token !== presented) return null;

  const email = (input.email || "").trim();
  if (!EMAIL_RE.test(email)) return null;

  const estimatedDeliveryDate = parseYmd(input.deliveryDate);
  if (!estimatedDeliveryDate) return null;

  const orderId = input.reference.trim();
  if (!orderId) return null;

  if (input.itemSlugs.some((slug) => isCheckoutTestProductSlug(slug))) {
    return null;
  }

  return {
    merchantId: GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
    orderId,
    email,
    deliveryCountry: "VN",
    estimatedDeliveryDate,
    lang: googleCustomerReviewsLang(input.locale),
  };
}

function scriptJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** Inline script for the order confirmation page. Values are JSON-encoded. */
export function googleCustomerReviewsOptInScript(optIn: GoogleCustomerReviewsOptIn) {
  const lang = optIn.lang ? `window.___gcfg={lang:${scriptJson(optIn.lang)}};` : "";
  const payload = scriptJson({
    merchant_id: optIn.merchantId,
    order_id: optIn.orderId,
    email: optIn.email,
    delivery_country: optIn.deliveryCountry,
    estimated_delivery_date: optIn.estimatedDeliveryDate,
  });
  return `${lang}window.renderOptIn=function(){window.gapi.load("surveyoptin",function(){window.gapi.surveyoptin.render(${payload});});};`;
}

export function googleCustomerReviewsBadgeScript() {
  return `merchantWidgetScript.addEventListener("load",function(){merchantwidget.start({merchant_id:${GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID},position:"RIGHT_BOTTOM",region:"VN"});});`;
}
