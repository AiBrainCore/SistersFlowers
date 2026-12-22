import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizeReviewBody,
  normalizeReviewName,
  reviewBodyError,
} from "@/lib/product-reviews";
import { productReviewsToXml } from "@/lib/google-merchant/product-reviews";

describe("product review text", () => {
  it("rejects a star-only note that is too short for Google", () => {
    assert.equal(reviewBodyError("Nice"), "too_short");
    assert.equal(reviewBodyError("   "), "too_short");
  });

  it("accepts a short sentence about the bouquet", () => {
    assert.equal(
      reviewBodyError("  The bouquet arrived fresh and matched the photo. "),
      null,
    );
    assert.equal(
      normalizeReviewBody("  The bouquet   arrived fresh. "),
      "The bouquet arrived fresh.",
    );
  });

  it("stores a blank name as a guest review", () => {
    assert.equal(normalizeReviewName("  "), null);
    assert.equal(normalizeReviewName("  Lan  "), "Lan");
  });
});

describe("product review feed", () => {
  it("exports only the approved review fields Google needs", () => {
    const xml = productReviewsToXml([
      {
        id: "rev1",
        stars: 5,
        body: "Fresh flowers & careful packing.",
        displayName: null,
        locale: "vi",
        createdAt: new Date("2026-12-22T04:00:00.000Z"),
        productName: "Bó hồng",
        productUrl: "https://sistersflowers.vn/vi/shop/hong",
        reviewUrl: "https://sistersflowers.vn/vi/shop/hong#review-rev1",
        sku: "SF-0018",
      },
    ]);
    assert.match(xml, /<version>2.5<\/version>/);
    assert.match(xml, /<review_id>rev1<\/review_id>/);
    assert.match(xml, /is_anonymous="true"/);
    assert.match(xml, /Fresh flowers &amp; careful packing\./);
    assert.match(xml, /<sku>SF-0018<\/sku>/);
    assert.match(xml, /<overall min="1" max="5">5<\/overall>/);
    assert.doesNotMatch(xml, /pending/);
  });
});
