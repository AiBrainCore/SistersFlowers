"use client";

import { useEffect } from "react";
import { GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID } from "@/lib/google-customer-reviews";
import { browserConsent, CONSENT_EVENT } from "@/lib/cookie-consent";
import { excludeAnalyticsInBrowser } from "@/lib/gtm";

/** Optional ratings widget; the separate post-purchase review invitation is unchanged. */
export function GoogleCustomerReviewsBadge() {
  useEffect(() => {
    const id = "merchantWidgetScript";
    const permitted = () => browserConsent()?.analytics === true &&
      !excludeAnalyticsInBrowser(window.location.pathname, document.cookie);
    function start() {
      if (!permitted() || document.getElementById(id)) return;
      const script = document.createElement("script");
      script.id = id;
      script.src = "https://www.gstatic.com/shopping/merchant/merchantwidget.js";
      script.async = true;
      script.addEventListener("load", () => {
        if (!permitted()) return;
        const widget = (window as Window & { merchantwidget?: { start: (input: Record<string, unknown>) => void } }).merchantwidget;
        widget?.start({merchant_id: GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID, position:"RIGHT_BOTTOM",region:"VN"});
      }, {once:true});
      document.body.appendChild(script);
    }
    function onFocus() {
      if (!permitted() && document.getElementById(id)) { window.location.reload(); return; }
      start();
    }
    start();
    window.addEventListener(CONSENT_EVENT, start);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener(CONSENT_EVENT, start);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  return null;
}
