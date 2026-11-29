import { readFile } from "fs/promises";
import path from "path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  LEGAL_HEIGHT_MM,
  LEGAL_WIDTH_MM,
  layoutRegions,
  mmToPt,
} from "@/lib/cards/geometry";
import { estimateWrappedLines } from "@/lib/cards/overflow";
import { CARD_COLOR_HEX, getCardTemplate } from "@/lib/cards/templates";
import type {
  CardCalibration,
  CardJobInput,
  CardSideCopy,
  CardTextColor,
} from "@/lib/cards/types";

export type CardPdfKind = "pass1" | "pass2" | "calibration1" | "calibration2";

type Fonts = {
  sans: PDFFont;
  sansBold: PDFFont;
  sansItalic: PDFFont;
  serif: PDFFont;
  serifBold: PDFFont;
};

function hexRgb(hex: string) {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function colorOf(c: CardTextColor) {
  return hexRgb(CARD_COLOR_HEX[c]);
}

async function loadFonts(doc: PDFDocument): Promise<Fonts> {
  doc.registerFontkit(fontkit);
  const dir = path.join(process.cwd(), "public/fonts/cards");
  // Prefer TTF — OTF/CFF subsetting via fontkit can throw on some builds.
  const [sansR, sansB, sansI, serifR, serifB] = await Promise.all([
    readFile(path.join(dir, "NotoSans-Regular.ttf")),
    readFile(path.join(dir, "NotoSans-Bold.ttf")),
    readFile(path.join(dir, "NotoSans-Italic.ttf")),
    readFile(path.join(dir, "NotoSerif-Regular.ttf")),
    readFile(path.join(dir, "NotoSerif-Bold.ttf")),
  ]);
  return {
    sans: await doc.embedFont(sansR, { subset: true }),
    sansBold: await doc.embedFont(sansB, { subset: true }),
    sansItalic: await doc.embedFont(sansI, { subset: true }),
    serif: await doc.embedFont(serifR, { subset: true }),
    serifBold: await doc.embedFont(serifB, { subset: true }),
  };
}

/**
 * Map card mm → Legal page points.
 *
 * Card: x along length (0 = left / first-feed end), y down from top edge (0 = top).
 * Pass 1 feeds x=0 first. Pass 2 feeds x=600 first after 180° in-plane turn (same face).
 *
 * Page: Legal width × height. Card height (210) centred in page width (215.9).
 * Feed direction = page Y downward from top (pdf-lib Y measured from bottom).
 */
function project(
  kind: CardPdfKind,
  xMm: number,
  yMm: number,
  ox: number,
  oy: number,
) {
  const pageW = mmToPt(LEGAL_WIDTH_MM);
  const pageH = mmToPt(LEGAL_HEIGHT_MM);
  const padX = (pageW - mmToPt(CARD_HEIGHT_MM)) / 2;
  const pass2 = kind === "pass2" || kind === "calibration2";

  if (!pass2) {
    const feedMm = xMm + ox;
    const acrossMm = yMm + oy;
    return {
      x: padX + mmToPt(acrossMm),
      y: pageH - mmToPt(feedMm),
    };
  }

  // After 180° paper turn, former x=600 is leading; across axis also reverses.
  const feedMm = CARD_WIDTH_MM - xMm + ox;
  const acrossMm = CARD_HEIGHT_MM - yMm + oy;
  return {
    x: padX + mmToPt(acrossMm),
    y: pageH - mmToPt(feedMm),
  };
}

/** Unit vector of card +X in page space (text reading direction along the strip). */
function cardXAxis(kind: CardPdfKind) {
  const a = project(kind, 0, 0, 0, 0);
  const b = project(kind, 10, 0, 0, 0);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { dx: dx / len, dy: dy / len };
}

/** Unit vector of card +Y (down the card face) in page space. */
function cardYAxis(kind: CardPdfKind) {
  const a = project(kind, 0, 0, 0, 0);
  const b = project(kind, 0, 10, 0, 0);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { dx: dx / len, dy: dy / len };
}

function drawLineMm(
  page: PDFPage,
  kind: CardPdfKind,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  ox: number,
  oy: number,
  opts: { thickness?: number; color?: ReturnType<typeof rgb>; opacity?: number },
) {
  page.drawLine({
    start: project(kind, x1, y1, ox, oy),
    end: project(kind, x2, y2, ox, oy),
    thickness: opts.thickness ?? 0.7,
    color: opts.color ?? hexRgb("#1a1a1a"),
    opacity: opts.opacity ?? 1,
  });
}

function drawTextInBox(
  page: PDFPage,
  kind: CardPdfKind,
  font: PDFFont,
  box: { x: number; y: number; w: number; h: number },
  copy: CardSideCopy,
  fontSizeMm: number,
  ox: number,
  oy: number,
) {
  const text = copy.text.replace(/\r/g, "").trim();
  if (!text) return;

  const sizePt = mmToPt(fontSizeMm);
  const lines = estimateWrappedLines(text, box.w, fontSizeMm);
  const lineHmm = fontSizeMm * 1.35;
  const blockHmm = lines.length * lineHmm;
  let top = box.y + (box.h - blockHmm) / 2;
  const xAxis = cardXAxis(kind);
  const yAxis = cardYAxis(kind);
  const angle = (Math.atan2(xAxis.dy, xAxis.dx) * 180) / Math.PI;

  for (const line of lines) {
    const widthPt = font.widthOfTextAtSize(line || " ", sizePt);
    const widthMm = widthPt / (72 / 25.4);
    let localX = box.x;
    if (copy.align === "center") localX = box.x + (box.w - widthMm) / 2;
    if (copy.align === "right") localX = box.x + box.w - widthMm;

    // pdf-lib draws from baseline; place baseline ~0.8em down from line top in card space.
    const baselineY = top + fontSizeMm * 0.8;
    const origin = project(kind, localX, baselineY, ox, oy);
    // Small correction: origin is at baseline-left in card space projected to page.
    void yAxis;

    page.drawText(line || " ", {
      x: origin.x,
      y: origin.y,
      size: sizePt,
      font,
      color: colorOf(copy.color),
      rotate: degrees(angle),
    });
    top += lineHmm;
  }
}

/**
 * Studio-style elongated cartouche (double stroke, scalloped mid-points).
 * Drawn fully inside one half — never crosses the centre gap.
 */
function drawOrnateCartouche(
  page: PDFPage,
  kind: CardPdfKind,
  box: { x: number; y: number; w: number; h: number },
  ox: number,
  oy: number,
  color: ReturnType<typeof rgb>,
) {
  const inset = 3;
  const x0 = box.x + inset;
  const y0 = box.y + inset;
  const x1 = box.x + box.w - inset;
  const y1 = box.y + box.h - inset;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  const bulge = Math.min(14, box.h * 0.08);

  const ring = (pad: number, thickness: number) => {
    const a = x0 + pad;
    const b = y0 + pad;
    const c = x1 - pad;
    const d = y1 - pad;
    const midX = (a + c) / 2;
    const midY = (b + d) / 2;
    const pts: Array<[number, number]> = [
      [a + 18, b],
      [midX - 28, b],
      [midX, b - bulge + pad * 0.3],
      [midX + 28, b],
      [c - 18, b],
      [c, b + 14],
      [c + bulge * 0.35 - pad * 0.2, midY],
      [c, d - 14],
      [c - 18, d],
      [midX + 28, d],
      [midX, d + bulge - pad * 0.3],
      [midX - 28, d],
      [a + 18, d],
      [a, d - 14],
      [a - bulge * 0.35 + pad * 0.2, midY],
      [a, b + 14],
      [a + 18, b],
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      drawLineMm(
        page,
        kind,
        pts[i]![0],
        pts[i]![1],
        pts[i + 1]![0],
        pts[i + 1]![1],
        ox,
        oy,
        { thickness, color, opacity: 0.95 },
      );
    }
    void mx;
    void my;
  };

  ring(0, 1.15);
  ring(2.4, 0.7);
}

function drawDecor(
  page: PDFPage,
  kind: CardPdfKind,
  job: CardJobInput,
  regions: ReturnType<typeof layoutRegions>,
  side: "left" | "right",
  ox: number,
  oy: number,
) {
  const template = getCardTemplate(job.templateId);
  const box = side === "left" ? regions.leftContent : regions.rightContent;
  const copy = side === "left" ? job.left : job.right;
  const ink = colorOf(copy.color || template.inkDefault);

  if (template.showOrnateFrame) {
    drawOrnateCartouche(page, kind, box, ox, oy, ink);
  }

  if (template.showModernRule) {
    const y = box.y + box.h * 0.2;
    drawLineMm(page, kind, box.x + box.w * 0.18, y, box.x + box.w * 0.82, y, ox, oy, {
      thickness: 0.8,
      color: hexRgb("#c24712"),
      opacity: 0.9,
    });
  }

  if (template.showBotanical) {
    const cx = side === "left" ? box.x + 16 : box.x + box.w - 16;
    const cy = box.y + box.h * 0.5;
    for (let i = 0; i < 10; i++) {
      const t0 = (i / 10) * Math.PI * 2;
      const t1 = ((i + 1) / 10) * Math.PI * 2;
      const rx = 8;
      const ry = 3.5;
      drawLineMm(
        page,
        kind,
        cx + Math.cos(t0) * rx,
        cy + Math.sin(t0) * ry,
        cx + Math.cos(t1) * rx,
        cy + Math.sin(t1) * ry,
        ox,
        oy,
        { thickness: 0.55, color: ink, opacity: 0.75 },
      );
    }
  }
}

function drawSide(
  page: PDFPage,
  kind: CardPdfKind,
  fonts: Fonts,
  job: CardJobInput,
  regions: ReturnType<typeof layoutRegions>,
  side: "left" | "right",
  ox: number,
  oy: number,
) {
  const template = getCardTemplate(job.templateId);
  const box = side === "left" ? regions.leftContent : regions.rightContent;
  const copy = side === "left" ? job.left : job.right;
  const size = side === "left" ? template.leftSizeMm : template.rightSizeMm;
  const fontBase = template.font === "serif" ? fonts.serif : fonts.sans;
  const fontBold = template.font === "serif" ? fonts.serifBold : fonts.sansBold;
  const font =
    template.id === "ornate" || template.id === "modern" ? fontBold : fontBase;

  drawDecor(page, kind, job, regions, side, ox, oy);

  const framePad = template.showOrnateFrame ? 14 : 6;
  const taglineHmm = (copy.tagline || "").trim()
    ? template.taglineSizeMm * 1.6
    : 0;
  const mainBox = {
    x: box.x + framePad,
    y: box.y + box.h * 0.16,
    w: Math.max(10, box.w - framePad * 2),
    h: box.h * 0.58 - taglineHmm,
  };
  drawTextInBox(page, kind, font, mainBox, copy, size, ox, oy);

  if ((copy.tagline || "").trim()) {
    drawTextInBox(
      page,
      kind,
      fonts.sansItalic,
      {
        x: mainBox.x,
        y: mainBox.y + mainBox.h + 4,
        w: mainBox.w,
        h: template.taglineSizeMm * 2.2,
      },
      {
        text: copy.tagline,
        tagline: "",
        align: copy.align,
        color: copy.color,
      },
      template.taglineSizeMm,
      ox,
      oy,
    );
  }
}

function drawCalibration(
  page: PDFPage,
  kind: CardPdfKind,
  regions: ReturnType<typeof layoutRegions>,
  ox: number,
  oy: number,
) {
  const pass2 = kind === "calibration2";
  const x0 = pass2 ? regions.gapEndMm : 0;
  const x1 = pass2 ? CARD_WIDTH_MM : regions.gapStartMm;
  const citrus = hexRgb("#c24712");
  const grey = hexRgb("#555555");

  for (let x = Math.ceil(x0 / 50) * 50; x <= x1 + 0.01; x += 50) {
    drawLineMm(page, kind, x, 4, x, 16, ox, oy, { thickness: 0.9, color: citrus });
  }
  for (let y = 0; y <= CARD_HEIGHT_MM; y += 35) {
    drawLineMm(page, kind, x0 + 4, y, x0 + 14, y, ox, oy, {
      thickness: 0.7,
      color: grey,
    });
  }
  const edge = pass2 ? regions.gapEndMm : regions.gapStartMm;
  drawLineMm(page, kind, edge, 18, edge, CARD_HEIGHT_MM - 18, ox, oy, {
    thickness: 0.6,
    color: citrus,
    opacity: 0.8,
  });
}

async function buildPdf(
  kind: CardPdfKind,
  job: CardJobInput | null,
  calibration: CardCalibration,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const fonts = await loadFonts(doc);
  const page = doc.addPage([mmToPt(LEGAL_WIDTH_MM), mmToPt(LEGAL_HEIGHT_MM)]);
  const regions = layoutRegions(calibration);
  const pass2 = kind === "pass2" || kind === "calibration2";
  const ox = pass2 ? calibration.pass2OffsetXMm : calibration.pass1OffsetXMm;
  const oy = pass2 ? calibration.pass2OffsetYMm : calibration.pass1OffsetYMm;

  // Paper-coloured centre gap: intentionally undrawn (no fill across the gap).
  if (kind === "calibration1" || kind === "calibration2") {
    drawCalibration(page, kind, regions, ox, oy);
  } else if (job) {
    drawSide(page, kind, fonts, job, regions, pass2 ? "right" : "left", ox, oy);
  }

  return doc.save();
}

export async function generateCardPassPdf(
  pass: "pass1" | "pass2",
  job: CardJobInput,
  calibration: CardCalibration,
) {
  return buildPdf(pass, job, calibration);
}

export async function generateCalibrationPdf(
  pass: "pass1" | "pass2",
  calibration: CardCalibration,
) {
  return buildPdf(pass === "pass1" ? "calibration1" : "calibration2", null, calibration);
}

export async function readPdfPageSizeMm(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const page = doc.getPage(0);
  const { width, height } = page.getSize();
  const k = 25.4 / 72;
  return {
    widthMm: width * k,
    heightMm: height * k,
    widthPt: width,
    heightPt: height,
  };
}
