"use server";

import { getStaffSession } from "@/lib/admin-auth";
import { roleAtLeast } from "@/lib/staff-roles";
import {
  getCardCalibration,
  saveCardCalibration,
} from "@/lib/cards/calibration";
import { DEFAULT_CALIBRATION } from "@/lib/cards/geometry";
import {
  generateCalibrationPdf,
  generateCardPassPdf,
  readPdfPageSizeMm,
} from "@/lib/cards/pdf";
import { detectCardOverflow } from "@/lib/cards/overflow";
import type {
  CardAlign,
  CardCalibration,
  CardJobInput,
  CardTemplateId,
  CardTextColor,
} from "@/lib/cards/types";

function bytesToBase64(bytes: Uint8Array) {
  return Buffer.from(bytes).toString("base64");
}

function parseJob(raw: unknown): CardJobInput | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const templateId = o.templateId as CardTemplateId;
  if (!["ornate", "botanical", "modern"].includes(templateId)) return null;
  const side = (v: unknown) => {
    if (!v || typeof v !== "object") return null;
    const s = v as Record<string, unknown>;
    const align = (s.align as CardAlign) || "center";
    const color = (s.color as CardTextColor) || "ink";
    if (!["left", "center", "right"].includes(align)) return null;
    if (!["ink", "forest", "crimson"].includes(color)) return null;
    return {
      text: typeof s.text === "string" ? s.text : "",
      tagline: typeof s.tagline === "string" ? s.tagline : "",
      align,
      color,
    };
  };
  const left = side(o.left);
  const right = side(o.right);
  if (!left || !right) return null;
  return { templateId, left, right };
}

async function requireCardStaff() {
  const staff = await getStaffSession();
  if (!staff || !roleAtLeast(staff.role, "manager")) {
    return null;
  }
  return staff;
}

export async function checkCardOverflowAction(jobRaw: unknown) {
  if (!(await requireCardStaff())) {
    return { ok: false as const, error: "Unauthorized" };
  }
  const job = parseJob(jobRaw);
  if (!job) return { ok: false as const, error: "Invalid job" };
  const calibration = await getCardCalibration();
  return {
    ok: true as const,
    warnings: detectCardOverflow(job, calibration),
  };
}

export async function generateCardPdfsAction(jobRaw: unknown) {
  if (!(await requireCardStaff())) {
    return { ok: false as const, error: "Unauthorized" };
  }
  const job = parseJob(jobRaw);
  if (!job) return { ok: false as const, error: "Invalid job" };

  const calibration = await getCardCalibration();
  const warnings = detectCardOverflow(job, calibration);

  const [pass1, pass2] = await Promise.all([
    generateCardPassPdf("pass1", job, calibration),
    generateCardPassPdf("pass2", job, calibration),
  ]);
  const [size1, size2] = await Promise.all([
    readPdfPageSizeMm(pass1),
    readPdfPageSizeMm(pass2),
  ]);

  return {
    ok: true as const,
    warnings,
    calibration: {
      gapWidthMm: calibration.gapWidthMm,
      printerKey: calibration.printerKey,
      hostKey: calibration.hostKey,
    },
    verifiedDigital: {
      pass1PageMm: size1,
      pass2PageMm: size2,
      noteEn:
        "Page size checked in the PDF file. Physical alignment on Brother DCP-T430W still needs a real print test.",
      noteVi:
        "Đã kiểm tra kích thước trang trong file PDF. Căn chỉnh vật lý trên Brother DCP-T430W vẫn cần in thử thật.",
    },
    files: {
      pass1: {
        filename: `sisters-card-pass1-legal.pdf`,
        base64: bytesToBase64(pass1),
      },
      pass2: {
        filename: `sisters-card-pass2-legal.pdf`,
        base64: bytesToBase64(pass2),
      },
    },
  };
}

export async function generateCalibrationPdfsAction() {
  if (!(await requireCardStaff())) {
    return { ok: false as const, error: "Unauthorized" };
  }
  const calibration = await getCardCalibration();
  const [pass1, pass2] = await Promise.all([
    generateCalibrationPdf("pass1", calibration),
    generateCalibrationPdf("pass2", calibration),
  ]);
  return {
    ok: true as const,
    files: {
      pass1: {
        filename: "sisters-card-calibrate-pass1.pdf",
        base64: bytesToBase64(pass1),
      },
      pass2: {
        filename: "sisters-card-calibrate-pass2.pdf",
        base64: bytesToBase64(pass2),
      },
    },
  };
}

export async function saveCardCalibrationAction(formData: FormData) {
  if (!(await requireCardStaff())) {
    return { ok: false as const, error: "Unauthorized" };
  }
  const num = (key: string, fallback: number) => {
    const v = Number(formData.get(key));
    return Number.isFinite(v) ? v : fallback;
  };
  const input: CardCalibration = {
    printerKey:
      String(formData.get("printerKey") || "").trim() ||
      DEFAULT_CALIBRATION.printerKey,
    hostKey:
      String(formData.get("hostKey") || "").trim() ||
      DEFAULT_CALIBRATION.hostKey,
    gapWidthMm: num("gapWidthMm", 30),
    outerMarginMm: num("outerMarginMm", 8),
    gapSafetyMm: num("gapSafetyMm", 5),
    pass1OffsetXMm: num("pass1OffsetXMm", 0),
    pass1OffsetYMm: num("pass1OffsetYMm", 0),
    pass2OffsetXMm: num("pass2OffsetXMm", 0),
    pass2OffsetYMm: num("pass2OffsetYMm", 0),
    notes: String(formData.get("notes") || ""),
  };
  try {
    const saved = await saveCardCalibration(input);
    return { ok: true as const, saved };
  } catch (e) {
    return {
      ok: false as const,
      error: e instanceof Error ? e.message : "Save failed",
    };
  }
}
