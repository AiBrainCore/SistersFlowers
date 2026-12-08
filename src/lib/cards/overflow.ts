import { layoutRegions } from "@/lib/cards/geometry";
import { getCardTemplate } from "@/lib/cards/templates";
import type {
  CardCalibration,
  CardJobInput,
  OverflowWarning,
} from "@/lib/cards/types";

/** Rough average glyph width factor for Latin + Vietnamese diacritics. */
const AVG_CHAR = 0.55;

function wrapLines(text: string, maxWidthMm: number, fontSizeMm: number) {
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [] as string[];
  const maxChars = Math.max(4, Math.floor(maxWidthMm / (fontSizeMm * AVG_CHAR)));
  const lines: string[] = [];
  for (const paragraph of clean.split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length <= maxChars) {
        current = next;
      } else {
        if (current) lines.push(current);
        if (word.length > maxChars) {
          for (let i = 0; i < word.length; i += maxChars) {
            lines.push(word.slice(i, i + maxChars));
          }
          current = "";
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function sideOverflow(
  side: "left" | "right",
  text: string,
  boxW: number,
  boxH: number,
  fontSizeMm: number,
): OverflowWarning | null {
  if (!text.trim()) return null;
  const lines = wrapLines(text, boxW, fontSizeMm);
  const lineHeight = fontSizeMm * 1.35;
  const needed = lines.length * lineHeight;
  if (needed <= boxH + 0.01) return null;
  return {
    side,
    messageEn: `${side === "left" ? "Left" : "Right"} text does not fit at the template size (${lines.length} lines need ~${needed.toFixed(0)} mm, box is ${boxH.toFixed(0)} mm). Shorten the text — we will not shrink it silently.`,
    messageVi: `Chữ ${side === "left" ? "trái" : "phải"} không vừa cỡ mẫu (${lines.length} dòng cần ~${needed.toFixed(0)} mm, khung ${boxH.toFixed(0)} mm). Hãy rút gọn — chúng tôi không thu nhỏ lén.`,
  };
}

export function detectCardOverflow(
  job: CardJobInput,
  calibration: Pick<
    CardCalibration,
    "gapWidthMm" | "outerMarginMm" | "gapSafetyMm"
  >,
): OverflowWarning[] {
  const template = getCardTemplate(job.templateId);
  const regions = layoutRegions(calibration);
  const warnings: OverflowWarning[] = [];
  // Frame + tagline reserve height so we never pretend text can use the full half.
  const framePad = template.showOrnateFrame ? 0.14 : 0.08;
  const tagReserve = (side: "left" | "right") => {
    const t = side === "left" ? job.left.tagline : job.right.tagline;
    return (t || "").trim() ? template.taglineSizeMm * 2.2 : 0;
  };
  const left = sideOverflow(
    "left",
    job.left.text,
    regions.leftContent.w * (template.showOrnateFrame ? 0.82 : 0.92),
    regions.leftContent.h * (1 - framePad * 2) * 0.58 - tagReserve("left"),
    template.leftSizeMm,
  );
  const right = sideOverflow(
    "right",
    job.right.text,
    regions.rightContent.w * (template.showOrnateFrame ? 0.82 : 0.92),
    regions.rightContent.h * (1 - framePad * 2) * 0.58 - tagReserve("right"),
    template.rightSizeMm,
  );
  if (left) warnings.push(left);
  if (right) warnings.push(right);
  return warnings;
}

export function estimateWrappedLines(
  text: string,
  maxWidthMm: number,
  fontSizeMm: number,
) {
  return wrapLines(text, maxWidthMm, fontSizeMm);
}
