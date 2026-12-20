import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { LEGAL_SELLER } from "@/lib/legal-seller";
import { formatVnd } from "@/lib/mail/copy";
import { billCopy } from "@/lib/payments/order-bill-copy";
import type { OrderBill } from "@/lib/payments/order-bill";

const ORANGE = rgb(194 / 255, 71 / 255, 18 / 255);
const INK = rgb(26 / 255, 23 / 255, 20 / 255);
const MUTED = rgb(92 / 255, 87 / 255, 79 / 255);
const CREAM = rgb(255 / 255, 244 / 255, 235 / 255);

function money(amount: number, locale: OrderBill["locale"]) {
  return formatVnd(amount, locale);
}

export async function renderOrderBillPdf(bill: OrderBill): Promise<Uint8Array> {
  const copy = billCopy[bill.locale];
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontDir = path.join(process.cwd(), "public/fonts/cards");
  const [regularBytes, boldBytes, logoBytes] = await Promise.all([
    readFile(path.join(fontDir, "NotoSans-Regular.ttf")),
    readFile(path.join(fontDir, "NotoSans-Bold.ttf")),
    readFile(path.join(process.cwd(), "public", BRAND.emailWordmarkWhite)),
  ]);
  const regular = await doc.embedFont(regularBytes, { subset: false });
  const bold = await doc.embedFont(boldBytes, { subset: false });
  const logo = await doc.embedPng(logoBytes);
  const page = doc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  page.drawRectangle({ x: 0, y: height - 108, width, height: 108, color: ORANGE });
  const logoWidth = 168;
  const logoHeight = (logo.height / logo.width) * logoWidth;
  page.drawImage(logo, {
    x: (width - logoWidth) / 2,
    y: height - 78,
    width: logoWidth,
    height: logoHeight,
  });

  let y = height - 136;
  page.drawText(copy.title, { x: 40, y, size: 16, font: bold, color: INK });
  page.drawText(bill.code, {
    x: width - 40 - bold.widthOfTextAtSize(bill.code, 12),
    y: y + 2,
    size: 12,
    font: bold,
    color: ORANGE,
  });
  y -= 22;
  page.drawText(copy.notVat, { x: 40, y, size: 9, font: regular, color: MUTED });

  y -= 28;
  const sellerLines = [
    `${copy.seller}: ${LEGAL_SELLER.legalNameVi}`,
    `${copy.taxCode}: ${LEGAL_SELLER.taxCode}`,
    `${copy.hq}: ${LEGAL_SELLER.addressVi}`,
    `${copy.branch}: ${bill.branchName} · ${bill.branchAddress}`,
    `${LEGAL_SELLER.phoneDisplay} · ${LEGAL_SELLER.email}`,
  ];
  for (const line of sellerLines) {
    page.drawText(line, { x: 40, y, size: 9, font: regular, color: INK });
    y -= 14;
  }

  y -= 10;
  page.drawRectangle({ x: 40, y: y - 52, width: width - 80, height: 64, color: CREAM });
  const customerLines = [
    `${copy.customer}: ${bill.customerName}`,
    `${copy.phone}: ${bill.phone}`,
    `${copy.address}: ${bill.address}`,
    `${copy.when}: ${bill.fulfillment === "pickup" ? copy.pickup : copy.deliveryMethod}${
      bill.deliveryDate ? ` · ${bill.deliveryDate}` : ""
    }${bill.deliveryTime ? ` · ${bill.deliveryTime}` : ""}`,
  ];
  let cy = y;
  for (const line of customerLines) {
    page.drawText(line.slice(0, 92), { x: 48, y: cy, size: 9, font: regular, color: INK });
    cy -= 13;
  }

  y -= 78;
  page.drawText(copy.item, { x: 40, y, size: 9, font: bold, color: MUTED });
  page.drawText(copy.qty, { x: 340, y, size: 9, font: bold, color: MUTED });
  page.drawText(copy.amount, { x: 460, y, size: 9, font: bold, color: MUTED });
  y -= 8;
  page.drawLine({
    start: { x: 40, y },
    end: { x: width - 40, y },
    thickness: 0.6,
    color: rgb(0.9, 0.85, 0.8),
  });
  y -= 16;
  for (const line of bill.lines) {
    page.drawText(line.name.slice(0, 48), { x: 40, y, size: 9, font: regular, color: INK });
    page.drawText(String(line.qty), { x: 344, y, size: 9, font: regular, color: INK });
    const amount = money(line.lineTotal, bill.locale);
    page.drawText(amount, {
      x: width - 40 - regular.widthOfTextAtSize(amount, 9),
      y,
      size: 9,
      font: regular,
      color: INK,
    });
    y -= 16;
  }

  y -= 8;
  const totals = [
    [copy.subtotal, money(bill.subtotal, bill.locale)],
    [copy.delivery, money(bill.deliveryFee, bill.locale)],
    [copy.total, money(bill.total, bill.locale)],
  ];
  for (const [label, value] of totals) {
    page.drawText(label, { x: 340, y, size: 10, font: bold, color: INK });
    page.drawText(value, {
      x: width - 40 - bold.widthOfTextAtSize(value, 10),
      y,
      size: 10,
      font: bold,
      color: INK,
    });
    y -= 16;
  }

  y -= 8;
  const pay =
    bill.paymentStatus === "paid"
      ? copy.paid
      : bill.paymentStatus === "deposit"
        ? `${copy.deposit}: ${money(bill.depositAmount, bill.locale)} · ${copy.remain}: ${money(bill.remain, bill.locale)}`
        : `${copy.payment}: ${bill.paymentStatus}`;
  page.drawText(pay, { x: 40, y, size: 9, font: regular, color: INK });

  return doc.save();
}
