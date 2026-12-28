import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
  googleCustomerReviewsBadgeScript,
  googleCustomerReviewsLang,
  googleCustomerReviewsOptIn,
  googleCustomerReviewsOptInScript,
} from "@/lib/google-customer-reviews";

const eligible = {
  source: "shop",
  status: "new",
  reference: "SF-TESTREF",
  email: "buyer@example.com",
  deliveryDate: "2026-12-26",
  locale: "en",
  trackingToken: "track-token",
  presentedToken: "track-token",
  itemSlugs: ["rose-bouquet"],
};

describe("googleCustomerReviewsOptIn", () => {
  it("builds the shared merchant payload for a web order", () => {
    assert.deepEqual(googleCustomerReviewsOptIn(eligible), {
      merchantId: GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
      orderId: "SF-TESTREF",
      email: "buyer@example.com",
      deliveryCountry: "VN",
      estimatedDeliveryDate: "2026-12-26",
      lang: "en",
    });
  });

  it("skips studio orders, cancelled orders, and mismatched tracking tokens", () => {
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, source: "studio" }),
      null,
    );
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, status: "cancelled" }),
      null,
    );
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, presentedToken: "other" }),
      null,
    );
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, presentedToken: "" }),
      null,
    );
  });

  it("skips orders without a buyer email, delivery date, or with the checkout test SKU", () => {
    assert.equal(googleCustomerReviewsOptIn({ ...eligible, email: null }), null);
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, email: "not-an-email" }),
      null,
    );
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, deliveryDate: null }),
      null,
    );
    assert.equal(
      googleCustomerReviewsOptIn({
        ...eligible,
        deliveryDate: "26/12/2026",
      }),
      null,
    );
    assert.equal(
      googleCustomerReviewsOptIn({
        ...eligible,
        itemSlugs: ["sf-checkout-test"],
      }),
      null,
    );
  });

  it("maps only Google-supported opt-in languages", () => {
    assert.equal(googleCustomerReviewsLang("vi"), null);
    assert.equal(googleCustomerReviewsLang("ko"), null);
    assert.equal(googleCustomerReviewsLang("ru"), "ru");
    assert.equal(googleCustomerReviewsLang("zh"), "zh-CN");
    assert.equal(
      googleCustomerReviewsOptIn({ ...eligible, locale: "vi" })?.lang,
      null,
    );
  });

  it("renders the required opt-in fields without a GTIN", () => {
    const script = googleCustomerReviewsOptInScript(
      googleCustomerReviewsOptIn(eligible)!,
    );
    assert.match(script, /"merchant_id":5905263409/);
    assert.match(script, /"order_id":"SF-TESTREF"/);
    assert.match(script, /"email":"buyer@example.com"/);
    assert.match(script, /"delivery_country":"VN"/);
    assert.match(script, /"estimated_delivery_date":"2026-12-26"/);
    assert.match(script, /window.___gcfg=\{lang:"en"\}/);
    assert.doesNotMatch(script, /gtin/);
    assert.doesNotMatch(
      googleCustomerReviewsOptInScript(
        googleCustomerReviewsOptIn({ ...eligible, locale: "vi" })!,
      ),
      /___gcfg/,
    );
  });

  it("starts the store widget for this Merchant Center account", () => {
    const script = googleCustomerReviewsBadgeScript();
    assert.match(script, /merchant_id:5905263409/);
    assert.match(script, /position:"RIGHT_BOTTOM"/);
    assert.match(script, /region:"VN"/);
  });
});
