import assert from "node:assert/strict";
import path from "path";
import { describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import { LEGAL_HEIGHT_MM, LEGAL_WIDTH_MM } from "@/lib/cards/geometry";
import { generateRasterTwoPassPdfs } from "@/lib/cards/raster-two-pass";

describe("raster Canva two-pass", () => {
  it("splits the sample PNG into Legal pages with 1 mm gap", async () => {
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
    assert.ok(Math.abs(meta.leftWmm - 299.5) < 0.01);
    for (const bytes of [pass1, pass2]) {
      const doc = await PDFDocument.load(bytes);
      const { width, height } = doc.getPage(0).getSize();
      const k = 25.4 / 72;
      assert.ok(Math.abs(width * k - LEGAL_WIDTH_MM) < 0.5);
      assert.ok(Math.abs(height * k - LEGAL_HEIGHT_MM) < 0.5);
    }
  });
});
