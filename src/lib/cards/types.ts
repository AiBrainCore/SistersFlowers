export type CardTemplateId = "classic" | "botanical" | "modern";

export type CardAlign = "left" | "center" | "right";

export type CardTextColor = "ink" | "forest" | "citrus";

export type CardSideCopy = {
  text: string;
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
