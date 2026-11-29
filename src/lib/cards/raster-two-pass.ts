import { readFile, writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";
import { PDFDocument, degrees } from "pdf-lib";
import {
  CARD_HEIGHT_MM,
  CARD_WIDTH_MM,
  LEGAL_HEIGHT_MM,
  LEGAL_WIDTH_MM,
  mmToPt,
} from "@/lib/cards/geometry";

export type RasterTwoPassOptions = {
  /** Absolute or cwd-relative path to full-card PNG/JPG. */
  imagePath: string;
  /**
   * Empty band at the centre of the 600 mm card (mm).
   * 0 = abut; 1 = tiny misalignment buffer (recommended minimum).
   */
  gapWidthMm?: number;
  /** Output DPI for embedded rasters (print). */
  dpi?: number;
  /**
   * If true, pass 1 prints the image’s RIGHT half and pass 2 the LEFT
   * (for feed workflows that expect ends swapped).
   */
  swapHalves?: boolean;
};

function clampGap(gap: number) {
  if (!Number.isFinite(gap) || gap < 0) return 0;
  return Math.min(40, gap);
}

/**
 * Build two Legal PDFs from one full Canva/raster artwork (600×210 mm space).
 * Image is fitted to full card width; letterboxed vertically if aspect differs.
 * Centre `gapWidthMm` is omitted from both crops (not drawn).
 */
export async function generateRasterTwoPassPdfs(opts: RasterTwoPassOptions) {
  const gapWidthMm = clampGap(opts.gapWidthMm ?? 1);
  const dpi = opts.dpi ?? 300;
  const swap = Boolean(opts.swapHalves);

  const input = path.isAbsolute(opts.imagePath)
    ? opts.imagePath
    : path.join(process.cwd(), opts.imagePath);

  const meta = await sharp(input).metadata();
  const srcW = meta.width || 1;
  const srcH = meta.height || 1;

  // Fit to card width; height from aspect (centred on 210 mm).
  const artWmm = CARD_WIDTH_MM;
  const artHmm = artWmm * (srcH / srcW);
  const artTopMm = (CARD_HEIGHT_MM - artHmm) / 2;

  const mid = CARD_WIDTH_MM / 2;
  const gapStart = mid - gapWidthMm / 2;
  const gapEnd = mid + gapWidthMm / 2;

  const leftWmm = gapStart; // from 0
  const rightWmm = CARD_WIDTH_MM - gapEnd;

  const leftPx0 = 0;
  const leftPx1 = Math.max(1, Math.round((gapStart / CARD_WIDTH_MM) * srcW));
  const rightPx0 = Math.min(srcW - 1, Math.round((gapEnd / CARD_WIDTH_MM) * srcW));
  const rightPx1 = srcW;

  async function cropHalf(
    px0: number,
    px1: number,
    targetWmm: number,
  ): Promise<Buffer> {
    const width = Math.max(1, px1 - px0);
    // Target pixels at dpi for the physical half on the card face
    const outW = Math.max(1, Math.round((targetWmm / 25.4) * dpi));
    const outH = Math.max(1, Math.round((artHmm / 25.4) * dpi));
    return sharp(input)
      .extract({ left: px0, top: 0, width, height: srcH })
      .resize(outW, outH, { fit: "fill" })
      .png()
      .toBuffer();
  }

  const [leftBuf, rightBuf] = await Promise.all([
    cropHalf(leftPx0, leftPx1, leftWmm),
    cropHalf(rightPx0, rightPx1, rightWmm),
  ]);

  /**
   * Orient a horizontal half so Legal page can draw it with:
   * - page width ≈ card height (across feed)
   * - page height direction = feed length
   * Leading edge of this half is at the TOP of the PDF.
   *
   * For pass1 (left half, feed x=0): rotate so left edge of half is at top.
   * For pass2 (right half, feed x=600 after paper 180°): rotate so right edge
   * of half is at top (matches opposite-end feed).
   */
  async function orientForPass(
    buf: Buffer,
    pass: "pass1" | "pass2",
  ): Promise<{ png: Buffer; feedMm: number; acrossMm: number }> {
    const feedMm = pass === "pass1" ? leftWmm : rightWmm;
    const acrossMm = artHmm;
    // sharp rotate: positive = clockwise
    // pass1: take left half (wide×tall art), rotate 90° CCW (-90) so former left becomes top
    // pass2: right half, rotate 90° CW (+90) so former right becomes top (for opposite feed)
    const rotated =
      pass === "pass1"
        ? await sharp(buf).rotate(-90).png().toBuffer()
        : await sharp(buf).rotate(90).png().toBuffer();
    return { png: rotated, feedMm, acrossMm };
  }

  const leftHalf = swap ? rightBuf : leftBuf;
  const rightHalf = swap ? leftBuf : rightBuf;
  // When swapped, feed lengths follow which physical half we assigned
  const pass1Source: "pass1" | "pass2" = swap ? "pass2" : "pass1";
  const pass2Source: "pass1" | "pass2" = swap ? "pass1" : "pass2";

  // Recompute feed mm if swapped
  const pass1FeedMm = swap ? rightWmm : leftWmm;
  const pass2FeedMm = swap ? leftWmm : rightWmm;

  const o1 = await orientForPass(leftHalf, "pass1");
  const o2 = await orientForPass(rightHalf, "pass2");
  // Fix feed mm after swap
  o1.feedMm = pass1FeedMm;
  o2.feedMm = pass2FeedMm;
  void pass1Source;
  void pass2Source;
  void artTopMm;

  async function buildPass(
    oriented: { png: Buffer; feedMm: number; acrossMm: number },
  ): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([mmToPt(LEGAL_WIDTH_MM), mmToPt(LEGAL_HEIGHT_MM)]);
    const img = await doc.embedPng(oriented.png);

    const pageW = mmToPt(LEGAL_WIDTH_MM);
    const pageH = mmToPt(LEGAL_HEIGHT_MM);
    // Across feed: centre the artwork height band on the Legal short side.
    // Oriented image width = across (art height), height = feed length.
    const drawAcross = mmToPt(CARD_HEIGHT_MM);
    const drawFeed = mmToPt(oriented.feedMm);
    const padX = (pageW - drawAcross) / 2;
    // Letterbox art within 210 mm if artHmm < 210
    const artAcrossPt = mmToPt(oriented.acrossMm);
    const padArt = (drawAcross - artAcrossPt) / 2;

    // Leading edge at top of page (y high in pdf-lib from bottom)
    page.drawImage(img, {
      x: padX + padArt,
      y: pageH - drawFeed,
      width: artAcrossPt,
      height: drawFeed,
      rotate: degrees(0),
    });

    return doc.save();
  }

  const [pass1, pass2] = await Promise.all([
    buildPass(o1),
    buildPass(o2),
  ]);

  return {
    pass1,
    pass2,
    meta: {
      srcW,
      srcH,
      gapWidthMm,
      artHmm,
      leftWmm: swap ? rightWmm : leftWmm,
      rightWmm: swap ? leftWmm : rightWmm,
      swapHalves: swap,
      noteEn:
        "Raster Canva art split for two Legal passes. Centre gap omitted from both crops. Physical join still needs a real Brother test at 100% scale.",
      noteVi:
        "Ảnh Canva tách hai lượt Legal. Khe giữa bị bỏ khỏi cả hai crop. Cần in thử Brother tỷ lệ 100%.",
    },
  };
}

export async function writeRasterTwoPassFiles(
  opts: RasterTwoPassOptions & { outDir: string; basename?: string },
) {
  const result = await generateRasterTwoPassPdfs(opts);
  const base = opts.basename || "canva-card";
  const gap = clampGap(opts.gapWidthMm ?? 1);
  const swap = opts.swapHalves ? "-swapped" : "";
  const p1 = path.join(opts.outDir, `${base}-pass1-gap${gap}mm${swap}.pdf`);
  const p2 = path.join(opts.outDir, `${base}-pass2-gap${gap}mm${swap}.pdf`);
  await writeFile(p1, result.pass1);
  await writeFile(p2, result.pass2);
  return { ...result, paths: { pass1: p1, pass2: p2 } };
}

/** Convenience for scripts that only have a buffer path. */
export async function readPngBytes(filePath: string) {
  return readFile(filePath);
}
