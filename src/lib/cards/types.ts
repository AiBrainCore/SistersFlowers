export type CardTemplateId = "ornate" | "botanical" | "modern";

export type CardAlign = "left" | "center" | "right";

/** ink = black; forest = botanical green; crimson = bright celebration red (studio Canva style). */
export type CardTextColor = "ink" | "forest" | "crimson";

export type CardSideCopy = {
  /** Main message (may be multiple lines). */
  text: string;
  /** Optional smaller italic line, e.g. "- FROM NGHE AN WITH LOVE -" */
  tagline: string;
  align: CardAlign;
  color: CardTextColor;
};

export type CardJobInput = {
  templateId: CardTemplateId;
  left: CardSideCopy;
  right: CardSideCopy;
};

export type CardCalibration = {
  printerKey: string;
  hostKey: string;
  /** Empty centre band width (mm), centred on the 600 mm mark. */
  gapWidthMm: number;
  /** Outer unprintable / safety margin from sheet edges (mm). */
  outerMarginMm: number;
  /** Extra inset from the centre gap on each side (mm). */
  gapSafetyMm: number;
  pass1OffsetXMm: number;
  pass1OffsetYMm: number;
  pass2OffsetXMm: number;
  pass2OffsetYMm: number;
  notes: string;
};

export type CardLayoutRegions = {
  cardWidthMm: number;
  cardHeightMm: number;
  gapStartMm: number;
  gapEndMm: number;
  gapWidthMm: number;
  leftContent: { x: number; y: number; w: number; h: number };
  rightContent: { x: number; y: number; w: number; h: number };
  legalWidthMm: number;
  legalHeightMm: number;
};

export type OverflowWarning = {
  side: "left" | "right";
  messageEn: string;
  messageVi: string;
};
