import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CARD_WIDTH_MM,
  DEFAULT_CALIBRATION,
  LEGAL_HEIGHT_MM,
  LEGAL_WIDTH_MM,
  layoutRegions,
} from "@/lib/cards/geometry";
import { detectCardOverflow } from "@/lib/cards/overflow";
import {
  generateCalibrationPdf,
  generateCardPassPdf,
  readPdfPageSizeMm,
} from "@/lib/cards/pdf";
import type { CardJobInput } from "@/lib/cards/types";

const job: CardJobInput = {
  templateId: "ornate",
  left: {
    text: "NHÀ CỐM CHÚC CÁC DÌ YÊU\nKHAI TRƯƠNG HỒNG PHÁT",
    tagline: "- FROM NGHE AN WITH LOVE -",
    align: "center",
    color: "crimson",
  },
  right: {
    text: "SISTERS FLOWERS",
    tagline: "- WITH LOVE -",
    align: "center",
    color: "crimson",
  },
};

describe("card layout geometry", () => {
  it("keeps a centred empty gap and separate content boxes", () => {
    const r = layoutRegions(DEFAULT_CALIBRATION);
    assert.equal(r.cardWidthMm, CARD_WIDTH_MM);
    assert.ok(r.gapWidthMm === 30);
    assert.ok(r.leftContent.x + r.leftContent.w <= r.gapStartMm + 0.001);
    assert.ok(r.rightContent.x >= r.gapEndMm - 0.001);
    assert.ok(r.gapEndMm - r.gapStartMm === r.gapWidthMm);
  });

  it("warns when text is far too long for the box", () => {
    const warnings = detectCardOverflow(
      {
        ...job,
        left: {
          text: "Labas ".repeat(80),
          tagline: "",
          align: "center",
          color: "crimson",
        },
      },
      DEFAULT_CALIBRATION,
    );
    assert.ok(warnings.some((w) => w.side === "left"));
  });
});

describe("card Legal PDFs", () => {
  it("emits Legal-sized pages for both passes (±0.5 mm)", async () => {
    const [p1, p2] = await Promise.all([
      generateCardPassPdf("pass1", job, DEFAULT_CALIBRATION),
      generateCardPassPdf("pass2", job, DEFAULT_CALIBRATION),
    ]);
    const s1 = await readPdfPageSizeMm(p1);
    const s2 = await readPdfPageSizeMm(p2);
    for (const s of [s1, s2]) {
      assert.ok(Math.abs(s.widthMm - LEGAL_WIDTH_MM) < 0.5, `w=${s.widthMm}`);
      assert.ok(Math.abs(s.heightMm - LEGAL_HEIGHT_MM) < 0.5, `h=${s.heightMm}`);
    }
  });

  it("builds calibration PDFs at the same page size", async () => {
    const bytes = await generateCalibrationPdf("pass1", DEFAULT_CALIBRATION);
    const s = await readPdfPageSizeMm(bytes);
    assert.ok(Math.abs(s.widthMm - LEGAL_WIDTH_MM) < 0.5);
    assert.ok(Math.abs(s.heightMm - LEGAL_HEIGHT_MM) < 0.5);
  });
});
