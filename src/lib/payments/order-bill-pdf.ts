import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { LEGAL_SELLER } from "@/lib/legal-seller";
import { formatVnd } from "@/lib/mail/copy";
import { billCopy } from "@/lib/payments/order-bill-copy";
import { qualifiesForFreeDelivery } from "@/lib/free-delivery";
import {
  billDisplayDate,
  billPlaceText,
  usableBillValue,
  type OrderBill,
} from "@/lib/payments/order-bill";

const ORANGE = rgb(194 / 255, 71 / 255, 18 / 255);
const INK = rgb(26 / 255, 23 / 255, 20 / 255);
const MUTED = rgb(92 / 255, 87 / 255, 79 / 255);
const CREAM = rgb(255 / 255, 244 / 255, 235 / 255);
const LINE = rgb(234 / 255, 217 / 255, 204 / 255);
const PAGE: [number, number] = [595.28, 841.89];
const LEFT = 42;
const BOTTOM = 56;

type TextRun = { text: string; bold?: boolean };

function wrap(text: string, font: PDFFont, size: number, maxWidth: number) {
  const words = text.split(/ +/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  const pushWord = (word: string) => {
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
      else {
        if (current) lines.push(current);
        current = word;
      }
      return;
    }
    if (current) {
      lines.push(current);
      current = "";
    }
    let chunk = "";
    for (const char of word) {
      const next = chunk + char;
      if (chunk && font.widthOfTextAtSize(next, size) > maxWidth) {
        lines.push(chunk);
        chunk = char;
      } else chunk = next;
    }
    current = chunk;
  };

  for (const word of words) pushWord(word);
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function wrappedRuns(
  runs: TextRun[],
  regular: PDFFont,
  bold: PDFFont,
  size: number,
  maxWidth: number,
) {
  return runs.flatMap((run) =>
    wrap(run.text, run.bold ? bold : regular, size, maxWidth).map((text) => ({
      text,
      bold: Boolean(run.bold),
    })),
  );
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

  let page = doc.addPage(PAGE);
  const { width, height } = page.getSize();
  const right = width - LEFT;
  let y = height;

  const drawHeader = (first: boolean) => {
    if (first) {
      page.drawRectangle({ x: 0, y: height - 88, width, height: 88, color: ORANGE });
      const logoWidth = 188;
      const logoHeight = (logo.height / logo.width) * logoWidth;
      page.drawImage(logo, {
        x: (width - logoWidth) / 2,
        y: height - 58,
        width: logoWidth,
        height: logoHeight,
      });
      y = height - 118;
      return;
    }
    page.drawRectangle({ x: 0, y: height - 36, width, height: 36, color: ORANGE });
    page.drawText(bill.code, {
      x: LEFT,
      y: height - 23,
      size: 10,
      font: bold,
      color: rgb(1, 1, 1),
    });
    y = height - 58;
  };

  const ensure = (needed: number) => {
    if (y - needed >= BOTTOM) return;
    page = doc.addPage(PAGE);
    drawHeader(false);
  };

  drawHeader(true);

  page.drawText(copy.title, { x: LEFT, y, size: 18, font: bold, color: INK });
  page.drawText(bill.code, {
    x: right - bold.widthOfTextAtSize(bill.code, 12),
    y: y + 3,
    size: 12,
    font: bold,
    color: ORANGE,
  });
  y -= 18;
  for (const line of wrap(copy.notVat, regular, 9, right - LEFT)) {
    page.drawText(line, { x: LEFT, y, size: 9, font: regular, color: MUTED });
    y -= 13;
  }

  const phone = usableBillValue(bill.phone);
  const pickup = bill.fulfillment === "pickup";
  const when = [billDisplayDate(bill.deliveryDate), bill.deliveryTime]
    .filter(Boolean)
    .join(" · ");
  const sellerRuns: TextRun[] = [
    { text: LEGAL_SELLER.legalNameVi, bold: true },
    { text: `${copy.taxCode}: ${LEGAL_SELLER.taxCode}` },
    { text: billPlaceText(LEGAL_SELLER.addressVi) },
    { text: `${LEGAL_SELLER.phoneDisplay} · ${LEGAL_SELLER.email}` },
  ];
  const customerRuns: TextRun[] = [
    { text: bill.customerName, bold: true },
    ...(phone ? [{ text: `${copy.phone}: ${phone}` }] : []),
    {
      text: `${pickup ? copy.pickup : copy.address}: ${billPlaceText(bill.address)}`,
    },
    { text: `${copy.branch}: ${bill.branchName}` },
    ...(when ? [{ text: `${copy.when}: ${when}` }] : []),
  ];

  const gap = 14;
  const colWidth = (right - LEFT - gap) / 2;
  const textWidth = colWidth - 22;
  const sellerLines = wrappedRuns(sellerRuns, regular, bold, 8.5, textWidth);
  const customerLines = wrappedRuns(customerRuns, regular, bold, 8.5, textWidth);
  const lineStep = 12.5;
  const boxPadTop = 22;
  const boxPadBottom = 12;
  const boxHeight =
    boxPadTop +
    Math.max(sellerLines.length, customerLines.length) * lineStep +
    boxPadBottom;

  y -= 10;
  ensure(boxHeight + 8);
  const boxTop = y;
  const boxBottom = boxTop - boxHeight;
  page.drawRectangle({
    x: LEFT,
    y: boxBottom,
    width: colWidth,
    height: boxHeight,
    color: CREAM,
  });
  page.drawRectangle({
    x: LEFT + colWidth + gap,
    y: boxBottom,
    width: colWidth,
    height: boxHeight,
    color: CREAM,
  });
  page.drawText(copy.seller.toUpperCase(), {
    x: LEFT + 11,
    y: boxTop - 14,
    size: 8,
    font: bold,
    color: ORANGE,
  });
  page.drawText(copy.customer.toUpperCase(), {
    x: LEFT + colWidth + gap + 11,
    y: boxTop - 14,
    size: 8,
    font: bold,
    color: ORANGE,
  });

  const drawRuns = (lines: TextRun[], x: number) => {
    let cursor = boxTop - boxPadTop - 2;
    for (const line of lines) {
      page.drawText(line.text, {
        x,
        y: cursor,
        size: 8.5,
        font: line.bold ? bold : regular,
        color: INK,
      });
      cursor -= lineStep;
    }
  };
  drawRuns(sellerLines, LEFT + 11);
  drawRuns(customerLines, LEFT + colWidth + gap + 11);
  y = boxBottom - 28;

  const qtyRight = right - 118;
  const drawTableHead = () => {
    page.drawText(copy.item, { x: LEFT, y, size: 9, font: bold, color: MUTED });
    const qtyLabel = copy.qty;
    page.drawText(qtyLabel, {
      x: qtyRight - bold.widthOfTextAtSize(qtyLabel, 9),
      y,
      size: 9,
      font: bold,
      color: MUTED,
    });
    page.drawText(copy.amount, {
      x: right - bold.widthOfTextAtSize(copy.amount, 9),
      y,
      size: 9,
      font: bold,
      color: MUTED,
    });
    y -= 8;
    page.drawLine({
      start: { x: LEFT, y },
      end: { x: right, y },
      thickness: 0.8,
      color: LINE,
    });
    y -= 18;
  };

  ensure(40);
  drawTableHead();

  for (const line of bill.lines) {
    const nameLines = wrap(line.name, regular, 10, qtyRight - LEFT - 28);
    const rowHeight = nameLines.length * 14 + 10;
    if (y - rowHeight < BOTTOM) {
      page = doc.addPage(PAGE);
      drawHeader(false);
      drawTableHead();
    }
    const amount = formatVnd(line.lineTotal, bill.locale);
    const qty = String(line.qty);
    page.drawText(qty, {
      x: qtyRight - regular.widthOfTextAtSize(qty, 10),
      y,
      size: 10,
      font: regular,
      color: INK,
    });
    page.drawText(amount, {
      x: right - regular.widthOfTextAtSize(amount, 10),
      y,
      size: 10,
      font: regular,
      color: INK,
    });
    for (const name of nameLines) {
      page.drawText(name, { x: LEFT, y, size: 10, font: regular, color: INK });
      y -= 14;
    }
    y -= 2;
    page.drawLine({
      start: { x: LEFT, y: y + 8 },
      end: { x: right, y: y + 8 },
      thickness: 0.4,
      color: LINE,
    });
    y -= 8;
  }

  ensure(78);
  y -= 6;
  const totals: Array<[string, string, boolean]> = [
    [copy.subtotal, formatVnd(bill.subtotal, bill.locale), false],
    [copy.delivery, formatVnd(bill.deliveryFee, bill.locale), false],
    [copy.total, formatVnd(bill.total, bill.locale), true],
  ];
  const totalsLeft = right - 210;
  for (const [label, value, strong] of totals) {
    const font = strong ? bold : regular;
    const size = strong ? 12 : 10;
    if (strong) {
      page.drawLine({
        start: { x: totalsLeft, y: y + 12 },
        end: { x: right, y: y + 12 },
        thickness: 0.8,
        color: LINE,
      });
    }
    page.drawText(label, { x: totalsLeft, y, size, font, color: INK });
    page.drawText(value, {
      x: right - font.widthOfTextAtSize(value, size),
      y,
      size,
      font,
      color: strong ? ORANGE : INK,
    });
    y -= strong ? 20 : 16;
  }

  if (
    qualifiesForFreeDelivery({
      citySlug: bill.citySlug,
      subtotal: bill.subtotal,
      km: bill.deliveryKm,
      fulfillment: bill.fulfillment,
    }) &&
    bill.deliveryFee === 0
  ) {
    const noteLines = wrap(copy.freeDeliveryNote, regular, 9, right - LEFT);
    ensure(12 + noteLines.length * 12);
    for (const line of noteLines) {
      page.drawText(line, {
        x: LEFT,
        y,
        size: 9,
        font: regular,
        color: MUTED,
      });
      y -= 12;
    }
    y -= 4;
  }

  const pay =
    bill.paymentStatus === "paid"
      ? copy.paid
      : bill.paymentStatus === "deposit"
        ? `${copy.deposit}: ${formatVnd(bill.depositAmount, bill.locale)} · ${copy.remain}: ${formatVnd(bill.remain, bill.locale)}`
        : copy.payment;
  ensure(20);
  page.drawText(pay, { x: LEFT, y: y - 4, size: 10, font: regular, color: INK });

  return doc.save();
}
