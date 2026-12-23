import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billCopy } from "@/lib/payments/order-bill-copy";
import { zaloBillShareHref } from "@/lib/payments/zalo-share";
import { renderOrderBillPdf } from "@/lib/payments/order-bill-pdf";
import type { OrderBill } from "@/lib/payments/order-bill";
import { locales } from "@/i18n/config";

const sample: OrderBill = {
  orderId: "ord",
  locale: "vi",
  code: "DL-261220-001",
  createdAt: new Date("2026-12-20T04:00:00Z"),
  customerName: "Lan",
  phone: "0900000000",
  email: "lan@example.com",
  address: "Đà Lạt",
  fulfillment: "delivery",
  deliveryDate: "2026-12-20",
  deliveryTime: "17:15",
  paymentStatus: "paid",
  paymentMethod: "vietqr",
  depositAmount: 0,
  remain: 0,
  subtotal: 600000,
  deliveryFee: 30000,
  deliveryKm: 3,
  total: 630000,
  lines: [{ name: "Bó hoa", qty: 1, unitPrice: 600000, lineTotal: 600000 }],
  branchName: "Đà Lạt",
  branchAddress: "Đà Lạt",
  branchPhone: "0327 453 536",
  trackingToken: "token",
  citySlug: "dalat",
  sellerName: "CÔNG TY TNHH SISTERS FLOWERS",
  sellerTaxCode: "0402369164",
  sellerAddress: "Đà Nẵng",
  sellerPhone: "0327 453 536",
  sellerEmail: "info@sistersflowers.vn",
};

describe("order bill", () => {
  it("has bill copy in every locale", () => {
    for (const locale of locales) {
      assert.ok(billCopy[locale].title.length > 2);
      assert.match(billCopy[locale].notVat, /VAT|GTGT|НДС|부가세|增值税/);
    }
  });

  it("opens the Zalo app share sheet on phones", () => {
    const url = "https://sistersflowers.vn/vi/order/bill/token";
    assert.equal(
      zaloBillShareHref(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
        url,
      ),
      `zaloshareext://shareext?url=${encodeURIComponent(url)}&type=8&version=1`,
    );
    assert.match(
      zaloBillShareHref("Mozilla/5.0 (Linux; Android 14)", url),
      /^intent:\/\/zaloapp\.com\/#Intent;/,
    );
    assert.equal(
      zaloBillShareHref("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", url),
      `https://zalo.me/share?url=${encodeURIComponent(url)}`,
    );
  });

  it("renders a PDF with the company receipt", async () => {
    const pdf = await renderOrderBillPdf(sample);
    assert.equal(Buffer.from(pdf.subarray(0, 4)).toString(), "%PDF");
    assert.ok(pdf.byteLength > 1000);
  });

  it("renders a pickup receipt when the phone is blank", async () => {
    const pdf = await renderOrderBillPdf({
      ...sample,
      code: "DL-261220-005",
      customerName: "quốc khoa",
      phone: "—",
      email: null,
      address: "27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng",
      fulfillment: "pickup",
      deliveryTime: "11:00",
      deliveryFee: 0,
      total: 450000,
      subtotal: 450000,
      lines: [
        {
          name: "bó xanh dương",
          qty: 1,
          unitPrice: 450000,
          lineTotal: 450000,
        },
      ],
    });
    assert.equal(Buffer.from(pdf.subarray(0, 4)).toString(), "%PDF");
    assert.ok(pdf.byteLength > 1000);
  });
});
