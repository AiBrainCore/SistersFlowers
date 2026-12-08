import type { CardCalibration, CardLayoutRegions } from "@/lib/cards/types";

/** Full gift-card artwork coordinate system (mm). */
export const CARD_WIDTH_MM = 600;
export const CARD_HEIGHT_MM = 210;

/**
 * Brother DCP-T430W reports max custom length ≈ 355.6 mm (Legal long edge).
 * Page size must stay ≤ Legal so the driver does not shrink a 600 mm design.
 */
export const LEGAL_WIDTH_MM = 215.9;
export const LEGAL_HEIGHT_MM = 355.6;

/**
 * Preferred Canva / studio custom sheet: across = card height (210),
 * feed length capped at 355 mm so the driver accepts the job without shrink.
 */
export const CANVA_SHEET_WIDTH_MM = CARD_HEIGHT_MM;
export const CANVA_SHEET_HEIGHT_MM = 355;

export const MM_TO_PT = 72 / 25.4;

export function mmToPt(mm: number) {
  return mm * MM_TO_PT;
}

export const DEFAULT_CALIBRATION: CardCalibration = {
  printerKey: "brother-dcp-t430w",
  hostKey: "default",
  gapWidthMm: 30,
  outerMarginMm: 8,
  gapSafetyMm: 5,
  pass1OffsetXMm: 0,
  pass1OffsetYMm: 0,
  pass2OffsetXMm: 0,
  pass2OffsetYMm: 0,
  notes: "",
};

export function layoutRegions(
  calibration: Pick<
    CardCalibration,
    "gapWidthMm" | "outerMarginMm" | "gapSafetyMm"
  >,
): CardLayoutRegions {
  // Allow 0–1 mm for near-seamless Canva raster splits; templates default ~30.
  const rawGap = Number(calibration.gapWidthMm);
  const gapWidthMm = Math.min(
    80,
    Math.max(0, Number.isFinite(rawGap) ? rawGap : 30),
  );
  const outer = Math.max(0, Number(calibration.outerMarginMm) || 0);
  const safety = Math.max(0, Number(calibration.gapSafetyMm) || 0);
  const mid = CARD_WIDTH_MM / 2;
  const gapStartMm = mid - gapWidthMm / 2;
  const gapEndMm = mid + gapWidthMm / 2;

  const leftX = outer;
  const leftW = Math.max(20, gapStartMm - safety - leftX);
  const rightX = gapEndMm + safety;
  const rightW = Math.max(20, CARD_WIDTH_MM - outer - rightX);
  const y = outer;
  const h = Math.max(20, CARD_HEIGHT_MM - outer * 2);

  return {
    cardWidthMm: CARD_WIDTH_MM,
    cardHeightMm: CARD_HEIGHT_MM,
    gapStartMm,
    gapEndMm,
    gapWidthMm,
    leftContent: { x: leftX, y, w: leftW, h },
    rightContent: { x: rightX, y, w: rightW, h },
    legalWidthMm: LEGAL_WIDTH_MM,
    legalHeightMm: LEGAL_HEIGHT_MM,
  };
}

/** Max feed length available on one Legal pass (mm). */
export function maxPassLengthMm() {
  return LEGAL_HEIGHT_MM;
}
