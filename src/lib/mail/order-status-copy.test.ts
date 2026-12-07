import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inquiryStudioCopy,
  orderStatusCopy,
  orderStudioCopy,
  studioPaymentCopy,
} from "@/lib/mail/copy";
import { locales, type Locale } from "@/i18n/config";

const STATUSES = [
  "accepted",
  "payment_accepted",
  "ready",
  "ready_pickup",
  "ready_ship",
  "dispatched",
  "completed",
  "cancelled",
] as const;

describe("order status customer emails", () => {
  it("has payment_accepted and pickup vs ship ready copy", () => {
    const paid = orderStatusCopy("en", "payment_accepted");
    assert.match(paid.subject("SF1"), /payment received/i);
    assert.match(paid.intro("Ann", "Da Lat"), /full payment|starting your bouquet/i);

    const pickup = orderStatusCopy("en", "ready_pickup");
    assert.match(pickup.subject("SF1"), /pickup/i);
    assert.match(pickup.intro("Ann", "Da Lat"), /collect/i);

    const ship = orderStatusCopy("en", "ready_ship");
    assert.match(ship.subject("SF1"), /deliver/i);
    assert.match(ship.intro("Ann", null), /delivery/i);

    const paidVi = orderStatusCopy("vi", "payment_accepted");
    assert.match(paidVi.heading, /thanh toán/i);
    const pickupVi = orderStatusCopy("vi", "ready_pickup");
    assert.match(pickupVi.intro("An", "Đà Lạt"), /nhận/i);
  });

  it("covers all five locales for every status", () => {
    for (const locale of locales) {
      for (const status of STATUSES) {
        const pack = orderStatusCopy(locale as Locale, status);
        assert.ok(pack.subject("SF1").includes("SF1"), `${locale}/${status} subject`);
        assert.ok(pack.heading.trim().length > 0, `${locale}/${status} heading`);
        assert.ok(
          pack.intro("Alex", "Da Nang").length > 10,
          `${locale}/${status} intro`,
        );
        assert.ok(pack.cta.trim().length > 0, `${locale}/${status} cta`);
      }
    }
  });

  it("uses Vietnamese studio mail for vi guests and English for others", () => {
    const studioVi = orderStudioCopy("vi");
    assert.match(studioVi.subject("SF1", "Lan"), /Đơn mới/i);
    assert.match(studioVi.openAdmin, /admin/i);
    assert.match(studioVi.branchLabel, /Chi nhánh/i);

    const studioEn = orderStudioCopy("en");
    assert.match(studioEn.subject("SF1", "Alex"), /New order/i);
    assert.match(studioEn.branchLabel, /Branch/i);

    const inquiryVi = inquiryStudioCopy("vi");
    assert.match(inquiryVi.studioOpen, /yêu cầu/i);
    assert.match(inquiryVi.studioHeading("Đà Lạt"), /Yêu cầu/i);

    const inquiryEn = inquiryStudioCopy("en");
    assert.match(inquiryEn.studioSubject("wedding", "Alex"), /inquiry/i);

    const paidVi = studioPaymentCopy("vi");
    assert.match(paidVi.subject("SF1"), /THANH TOÁN|ĐÃ THANH TOÁN/i);
    assert.match(paidVi.heading, /thanh toán/i);

    const paidEn = studioPaymentCopy("en");
    assert.match(paidEn.subject("SF1"), /PAID/i);
    assert.match(paidEn.heading, /Payment confirmed/i);
  });
});
