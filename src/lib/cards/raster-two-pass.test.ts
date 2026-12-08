import assert from "node:assert/strict";
import { readFile } from "fs/promises";
import path from "path";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import {
  CANVA_SHEET_HEIGHT_MM,
  CANVA_SHEET_WIDTH_MM,
  LEGAL_HEIGHT_MM,
  LEGAL_WIDTH_MM,
} from "@/lib/cards/geometry";
import {
  generateRasterSinglePassPdf,
  generateRasterTwoPassPdfs,
} from "@/lib/cards/raster-two-pass";

describe("raster Canva two-pass", () => {
  it("splits the sample PNG into 210×355 mm pages with 1 mm gap", async () => {
    const imagePath = path.join(
      process.cwd(),
      "public/cards/jobs/nha-com-full.png",
    );
    const { pass1, pass2, meta } = await generateRasterTwoPassPdfs({
      imagePath,
      gapWidthMm: 1,
      dpi: 150,
    });
    assert.equal(meta.gapWidthMm, 1);
    assert.equal(meta.pageWidthMm, CANVA_SHEET_WIDTH_MM);
    assert.equal(meta.pageHeightMm, CANVA_SHEET_HEIGHT_MM);
    assert.ok(Math.abs(meta.leftWmm - 299.5) < 0.01);
    for (const bytes of [pass1, pass2]) {
      const doc = await PDFDocument.load(bytes);
      const { width, height } = doc.getPage(0).getSize();
      const k = 25.4 / 72;
      assert.ok(Math.abs(width * k - CANVA_SHEET_WIDTH_MM) < 0.5);
      assert.ok(Math.abs(height * k - CANVA_SHEET_HEIGHT_MM) < 0.5);
    }
  });

  it("accepts an in-memory buffer and optional Legal page size", async () => {
    const imageBuffer = await readFile(
      path.join(process.cwd(), "public/cards/jobs/nha-com-full.png"),
    );
    const { pass1, meta } = await generateRasterTwoPassPdfs({
      imageBuffer,
      gapWidthMm: 0,
      dpi: 100,
      pageWidthMm: LEGAL_WIDTH_MM,
      pageHeightMm: LEGAL_HEIGHT_MM,
    });
    assert.equal(meta.pageWidthMm, LEGAL_WIDTH_MM);
    const doc = await PDFDocument.load(pass1);
    const { width, height } = doc.getPage(0).getSize();
    const k = 25.4 / 72;
    assert.ok(Math.abs(width * k - LEGAL_WIDTH_MM) < 0.5);
    assert.ok(Math.abs(height * k - LEGAL_HEIGHT_MM) < 0.5);
  });

  it("builds a single 210×355 mm page scaled to fit", async () => {
    const imagePath = path.join(
      process.cwd(),
      "public/cards/jobs/nha-com-full.png",
    );
    const { pdf, meta } = await generateRasterSinglePassPdf({
      imagePath,
      dpi: 100,
    });
    assert.equal(meta.mode, "single355");
    assert.ok(meta.drawFeedMm <= CANVA_SHEET_HEIGHT_MM + 0.05);
    assert.ok(meta.drawAcrossMm <= CANVA_SHEET_WIDTH_MM + 0.05);
    const doc = await PDFDocument.load(pdf);
    const { width, height } = doc.getPage(0).getSize();
    const k = 25.4 / 72;
    assert.ok(Math.abs(width * k - CANVA_SHEET_WIDTH_MM) < 0.5);
    assert.ok(Math.abs(height * k - CANVA_SHEET_HEIGHT_MM) < 0.5);
  });
});
