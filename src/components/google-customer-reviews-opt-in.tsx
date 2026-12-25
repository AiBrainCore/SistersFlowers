"use client";

import { useEffect } from "react";
import type { GoogleCustomerReviewsOptIn } from "@/lib/google-customer-reviews";

declare global {
  interface Window {
    renderOptIn?: () => void;
    ___gcfg?: { lang?: string };
    gapi?: {
      load: (name: string, callback: () => void) => void;
      surveyoptin?: {
        render: (options: Record<string, string | number>) => void;
      };
    };
  }
}

const SCRIPT_ID = "gcr-optin-script";

export function GoogleCustomerReviewsOptIn({
  optIn,
}: {
  optIn: GoogleCustomerReviewsOptIn;
}) {
  useEffect(() => {
    if (optIn.lang) {
      window.___gcfg = { lang: optIn.lang };
    }

    window.renderOptIn = () => {
      window.gapi?.load("surveyoptin", () => {
        window.gapi?.surveyoptin?.render({
          merchant_id: optIn.merchantId,
          order_id: optIn.orderId,
          email: optIn.email,
          delivery_country: optIn.deliveryCountry,
          estimated_delivery_date: optIn.estimatedDeliveryDate,
        });
      });
    };

    if (document.getElementById(SCRIPT_ID)) {
      window.renderOptIn();
      return;
    }

    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = "https://apis.google.com/js/platform.js?onload=renderOptIn";
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
  }, [
    optIn.deliveryCountry,
    optIn.email,
    optIn.estimatedDeliveryDate,
    optIn.lang,
    optIn.merchantId,
    optIn.orderId,
  ]);

  return null;
}
