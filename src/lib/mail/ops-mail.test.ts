import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ordersInboxForCity, studioInboxForCity } from "@/lib/mail/config";
import {
  labelFulfillment,
  labelPaymentStatus,
  labelZone,
} from "@/lib/mail/ops-labels";
import { citySubjectTag } from "@/lib/mail/studio";
import {
  buildOrderCustomerEmail,
  buildOrderStudioEmail,
  buildStudioPaymentConfirmedEmail,
} from "@/lib/mail/templates";

const sample = {
  locale: "en" as const,
  reference: "DL-261220-007",
  customerName: "Lan",
  phone: "0900000000",
  email: null,
  address: "12 Tran Hung Dao",
  zone: "pickup:dalat",
  citySlug: "dalat",
  deliveryDate: "2026-12-20",
  deliveryTime: "13:15",
  fulfillment: "pickup",
  paymentMethod: "cod",
  paymentStatus: "cod",
  depositAmount: 0,
  productionDate: "2026-12-20",
  source: "studio",
  subtotal: 350000,
  deliveryFee: 0,
  deliveryTotal: 350000,
  items: [{ name: "Bó hoa", qty: 1, price: 350000 }],
};

describe("operational mail routing and Vietnamese labels", () => {
  it("sends both branches to orders@ and keeps inquiries on info@", () => {
    assert.equal(ordersInboxForCity("dalat"), "orders@sistersflowers.vn");
    assert.equal(ordersInboxForCity("danang"), "orders@sistersflowers.vn");
    assert.equal(studioInboxForCity("dalat"), "info@sistersflowers.vn");
  });

  it("uses branch subject tags and Vietnamese operational labels", () => {
    assert.equal(citySubjectTag("dalat"), "[ĐÀ LẠT]");
    assert.equal(citySubjectTag("danang"), "[ĐÀ NẴNG]");
    assert.equal(labelFulfillment("pickup"), "Nhận tại cửa hàng");
    assert.equal(labelPaymentStatus("cod"), "Thanh toán khi nhận hàng");
    assert.equal(labelZone("pickup:dalat", "dalat"), "Nhận tại cửa hàng Đà Lạt");
  });

  it("renders internal new-order mail in Vietnamese without unsubscribe", () => {
    const mail = buildOrderStudioEmail({ ...sample, orderId: "ord_1" });
    assert.match(mail.subject, /^\[ĐÀ LẠT\] Đơn hàng mới – DL-261220-007$/);
    assert.match(mail.html, /Nhận tại cửa hàng/);
    assert.match(mail.html, /Thanh toán khi nhận hàng/);
    assert.match(mail.html, /English/);
    assert.doesNotMatch(mail.html, /unsubscribe|hủy đăng ký/i);
    assert.match(mail.html, /cid:sf-social-tiktok/);
    assert.match(mail.html, /width="36" height="36"/);
    assert.doesNotMatch(mail.html, /\bpickup\b|\bcod\b/);
    assert.match(mail.html, /orders@sistersflowers\.vn/);
  });

  it("does not tell pickup staff to arrange delivery", () => {
    const mail = buildStudioPaymentConfirmedEmail({
      orderId: "ord_1",
      reference: "DL-261220-007",
      customerName: "Lan",
      phone: "0900000000",
      amount: 350000,
      citySlug: "dalat",
      fulfillment: "pickup",
      paymentStatus: "paid",
      remain: 0,
      total: 350000,
      totalReceived: 350000,
      event: "paid",
      productionDate: "2026-12-21",
    });
    assert.match(mail.subject, /\[ĐÀ LẠT\] Đã thanh toán đầy đủ/);
    assert.match(mail.html, /Số tiền lần này/);
    assert.match(mail.html, /Tổng đã nhận/);
    assert.match(mail.html, /Còn lại/);
    assert.match(mail.html, /Trạng thái thanh toán/);
    assert.doesNotMatch(mail.html, /Grab/i);
    assert.match(mail.html, /nhận tại cửa hàng/i);
    assert.match(mail.html, /cid:sf-social-zalo/);
    assert.match(mail.html, /max-width:36px/);
  });

  it("sends the customer to the order pay link without embedding bank numbers", () => {
    const mail = buildOrderCustomerEmail({
      ...sample,
      locale: "en",
      sellerName: "Hộ kinh doanh Sister Flower",
      sellerTaxCode: "044192008767",
      payUrl: "https://sistersflowers.vn/en/order/pay/token-1",
    });
    assert.match(mail.html, /https:\/\/sistersflowers\.vn\/en\/order\/pay\/token-1/);
    assert.match(mail.html, /Pay with VietQR/);
    assert.match(mail.html, /Hộ kinh doanh Sister Flower/);
    assert.doesNotMatch(mail.html, /account number|số tài khoản/i);
  });
});
