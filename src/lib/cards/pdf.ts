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

function strokePoly(
  page: PDFPage,
  kind: CardPdfKind,
  pts: Array<[number, number]>,
  ox: number,
  oy: number,
  color: ReturnType<typeof rgb>,
  thickness: number,
) {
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
}

/**
 * One continuous Canva-like cartouche interrupted by the centre gap.
 *
 * Left half: ornate OUTER left + top/bottom rails that stop before the gap
 * (open toward centre — no vertical bar on the gap edge).
 * Right half: mirror. Never draws across the gap, never two closed stamps.
 */
function drawOrnateOpenPanel(
  page: PDFPage,
  kind: CardPdfKind,
  box: { x: number; y: number; w: number; h: number },
  side: "left" | "right",
  ox: number,
  oy: number,
  color: ReturnType<typeof rgb>,
) {
  const inset = 4;
  const xOuter = side === "left" ? box.x + inset : box.x + box.w - inset;
  const xInner = side === "left" ? box.x + box.w - inset : box.x + inset;
  const y0 = box.y + inset;
  const y1 = box.y + box.h - inset;
  const midY = (y0 + y1) / 2;
  const bulge = Math.min(16, box.h * 0.09);
  const towardGap = side === "left" ? 1 : -1;

  const ring = (pad: number, thickness: number) => {
    // Outer vertical (away from gap) with mid scallop like the Canva plaque.
    const xo = xOuter + (side === "left" ? pad : -pad);
    const xi = xInner - towardGap * pad;
    const top = y0 + pad;
    const bot = y1 - pad;
    const my = midY;

    // Soft terminal near the gap (open end) — small inward tick, not a full side.
    const tip = 7;

    if (side === "left") {
      // Outer left scalloped edge (bottom → top via mid bulge outward)
      strokePoly(
        page,
        kind,
        [
          [xo, bot - 12],
          [xo - bulge * 0.15, bot - 4],
          [xo, bot],
          [xo - bulge * 0.55, my],
          [xo, top],
          [xo - bulge * 0.15, top + 4],
          [xo, top + 12],
        ],
        ox,
        oy,
        color,
        thickness,
      );
      // Top rail toward gap, open end
      strokePoly(
        page,
        kind,
        [
          [xo, top],
          [xo + 22, top],
          [xi - 18, top],
          [xi - 6, top + 1.5],
          [xi, top + tip],
        ],
        ox,
        oy,
        color,
        thickness,
      );
      // Bottom rail toward gap, open end
      strokePoly(
        page,
        kind,
        [
          [xo, bot],
          [xo + 22, bot],
          [xi - 18, bot],
          [xi - 6, bot - 1.5],
          [xi, bot - tip],
        ],
        ox,
        oy,
        color,
        thickness,
      );
    } else {
      strokePoly(
        page,
        kind,
        [
          [xo, top + 12],
          [xo + bulge * 0.15, top + 4],
          [xo, top],
          [xo + bulge * 0.55, my],
          [xo, bot],
          [xo + bulge * 0.15, bot - 4],
          [xo, bot - 12],
        ],
        ox,
        oy,
        color,
        thickness,
      );
      strokePoly(
        page,
        kind,
        [
          [xo, top],
          [xo - 22, top],
          [xi + 18, top],
          [xi + 6, top + 1.5],
          [xi, top + tip],
        ],
        ox,
        oy,
        color,
        thickness,
      );
      strokePoly(
        page,
        kind,
        [
          [xo, bot],
          [xo - 22, bot],
          [xi + 18, bot],
          [xi + 6, bot - 1.5],
          [xi, bot - tip],
        ],
        ox,
        oy,
        color,
        thickness,
      );
    }
  };

  ring(0, 1.2);
  ring(2.6, 0.65);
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
    drawOrnateOpenPanel(page, kind, box, side, ox, oy, ink);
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
