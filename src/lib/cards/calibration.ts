import { prisma } from "@/lib/db";
import { DEFAULT_CALIBRATION } from "@/lib/cards/geometry";
import type { CardCalibration } from "@/lib/cards/types";

function rowToCalibration(row: {
  printerKey: string;
  hostKey: string;
  gapWidthMm: number;
  outerMarginMm: number;
  gapSafetyMm: number;
  pass1OffsetXMm: number;
  pass1OffsetYMm: number;
  pass2OffsetXMm: number;
  pass2OffsetYMm: number;
  notes: string;
}): CardCalibration {
  return {
    printerKey: row.printerKey,
    hostKey: row.hostKey,
    gapWidthMm: row.gapWidthMm,
    outerMarginMm: row.outerMarginMm,
    gapSafetyMm: row.gapSafetyMm,
    pass1OffsetXMm: row.pass1OffsetXMm,
    pass1OffsetYMm: row.pass1OffsetYMm,
    pass2OffsetXMm: row.pass2OffsetXMm,
    pass2OffsetYMm: row.pass2OffsetYMm,
    notes: row.notes,
  };
}

export async function getCardCalibration(
  printerKey = DEFAULT_CALIBRATION.printerKey,
  hostKey = DEFAULT_CALIBRATION.hostKey,
): Promise<CardCalibration> {
  try {
    const row = await prisma.cardPrintProfile.findUnique({
      where: { printerKey_hostKey: { printerKey, hostKey } },
    });
    if (row) return rowToCalibration(row);
  } catch {
    // Table may not exist yet before migrate — fall back to defaults.
  }
  return { ...DEFAULT_CALIBRATION, printerKey, hostKey };
}

export async function saveCardCalibration(
  input: CardCalibration,
): Promise<CardCalibration> {
  const row = await prisma.cardPrintProfile.upsert({
    where: {
      printerKey_hostKey: {
        printerKey: input.printerKey,
        hostKey: input.hostKey || "default",
      },
    },
    create: {
      printerKey: input.printerKey,
      hostKey: input.hostKey || "default",
      gapWidthMm: input.gapWidthMm,
      outerMarginMm: input.outerMarginMm,
      gapSafetyMm: input.gapSafetyMm,
      pass1OffsetXMm: input.pass1OffsetXMm,
      pass1OffsetYMm: input.pass1OffsetYMm,
      pass2OffsetXMm: input.pass2OffsetXMm,
      pass2OffsetYMm: input.pass2OffsetYMm,
      notes: input.notes || "",
    },
    update: {
      gapWidthMm: input.gapWidthMm,
      outerMarginMm: input.outerMarginMm,
      gapSafetyMm: input.gapSafetyMm,
      pass1OffsetXMm: input.pass1OffsetXMm,
      pass1OffsetYMm: input.pass1OffsetYMm,
      pass2OffsetXMm: input.pass2OffsetXMm,
      pass2OffsetYMm: input.pass2OffsetYMm,
      notes: input.notes || "",
    },
  });
  return rowToCalibration(row);
}
