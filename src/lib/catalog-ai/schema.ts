import { CATALOG_TAXONOMY, type AttributeKind } from "./taxonomy";
import { COPY_LIMITS, normalizeCopy, splitKey, type CopyKey, type CopyTask, type CopyValues } from "./copy";

const slugsOf = (kind: AttributeKind) =>
  CATALOG_TAXONOMY.filter((row) => row.kind === kind).map((row) => row.slug);

export const FLOWER_SLUGS = slugsOf("flower");
export const COLOR_SLUGS = slugsOf("color");
export const STYLE_SLUGS = slugsOf("style");
export const ARRANGEMENT_SLUGS = slugsOf("arrangement");
export const OCCASION_SLUGS = [
  "birthday",
  "romance",
  "anniversary",
  "congratulations",
  "condolences",
  "wedding",
  "graduation",
  "christmas",
  "everyday",
];

export class CatalogAiValidationError extends Error {}

export type Analysis = {
  mainFlowers: string[];
  secondaryFlowers: string[];
  colors: string[];
  styles: string[];
  occasions: string[];
  arrangementType: string;
  wrapping: string;
  dominantColor: string;
  confidence: number;
  warnings: string[];
};

const enumList = (values: string[]) => ({ type: "array", items: { type: "string", enum: values } });

export function analysisSchema() {
  const properties = {
    mainFlowers: enumList(FLOWER_SLUGS),
    secondaryFlowers: enumList(FLOWER_SLUGS),
    colors: enumList(COLOR_SLUGS),
    styles: enumList(STYLE_SLUGS),
    occasions: enumList(OCCASION_SLUGS),
    arrangementType: { type: "string", enum: [...ARRANGEMENT_SLUGS, "other"] },
    wrapping: { type: "string" },
    dominantColor: { type: "string", enum: COLOR_SLUGS },
    confidence: { type: "number" },
    warnings: { type: "array", items: { type: "string" } },
  };
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

function fail(message: string): never {
  throw new CatalogAiValidationError(message);
}

function objectOf(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail("AI response is not an object");
  return raw as Record<string, unknown>;
}

function slugList(raw: Record<string, unknown>, key: string, allowed: string[], max: number) {
  const value = raw[key];
  if (!Array.isArray(value)) fail(`${key} must be a list`);
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !allowed.includes(item)) fail(`${key} has unknown value ${String(item).slice(0, 40)}`);
    if (!out.includes(item)) out.push(item);
  }
  return out.slice(0, max);
}

function shortText(value: unknown, key: string, max: number) {
  if (typeof value !== "string") fail(`${key} must be text`);
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length > max) fail(`${key} is too long`);
  if (/[<>]/.test(text)) fail(`${key} contains markup`);
  return text;
}

export function validateAnalysis(
  input: unknown,
  product: { productType: string; nameEn?: string; nameVi?: string },
): Analysis {
  const raw = objectOf(input);
  const mainFlowers = slugList(raw, "mainFlowers", FLOWER_SLUGS, 4);
  const secondaryFlowers = slugList(raw, "secondaryFlowers", FLOWER_SLUGS, 4).filter(
    (slug) => !mainFlowers.includes(slug),
  );
  const colors = slugList(raw, "colors", COLOR_SLUGS, 5);
  const styles = slugList(raw, "styles", STYLE_SLUGS, 3);
  let occasions = slugList(raw, "occasions", OCCASION_SLUGS, 3);
  const arrangementType = raw.arrangementType;
  if (typeof arrangementType !== "string" || ![...ARRANGEMENT_SLUGS, "other"].includes(arrangementType)) {
    fail("arrangementType is not allowed");
  }
  const dominantColor = raw.dominantColor;
  if (typeof dominantColor !== "string" || !COLOR_SLUGS.includes(dominantColor)) fail("dominantColor is not allowed");
  if (!colors.length) fail("No color was identified");
  if (!colors.includes(dominantColor)) colors.unshift(dominantColor);
  const confidence = raw.confidence;
  if (typeof confidence !== "number" || !Number.isFinite(confidence) || confidence < 0 || confidence > 1) {
    fail("confidence must be between 0 and 1");
  }
  if (confidence < 0.4) fail(`Low analysis confidence (${confidence})`);
  const warningsRaw = raw.warnings;
  if (!Array.isArray(warningsRaw)) fail("warnings must be a list");
  const warnings = warningsRaw.slice(0, 5).map((item) => shortText(item, "warnings", 200)).filter(Boolean);
  const wrapping = shortText(raw.wrapping, "wrapping", 120);

  const names = `${product.nameEn || ""} ${product.nameVi || ""}`.toLowerCase();
  const flowerless = product.productType === "christmas-tree" || /succulent|sen đá|sen da/.test(names);
  if (!flowerless && !mainFlowers.length) fail("No flower was identified");
  if (product.productType === "stand-funeral") occasions = ["condolences"];
  else if (product.productType === "christmas-tree") occasions = ["christmas"];
  else occasions = occasions.filter((slug) => slug !== "condolences" || occasions.length === 1);
  if (!occasions.length) fail("No occasion was identified");

  return {
    mainFlowers,
    secondaryFlowers,
    colors,
    styles,
    occasions,
    arrangementType,
    wrapping,
    dominantColor,
    confidence,
    warnings,
  };
}

export function copySchema(tasks: CopyTask[]) {
  const properties = Object.fromEntries(tasks.map((task) => [task.key, { type: "string" }]));
  return { type: "object", properties, required: tasks.map((task) => task.key), additionalProperties: false };
}

const SCRIPTS: Partial<Record<string, RegExp>> = {
  Ru: /\p{Script=Cyrillic}/u,
  Ko: /\p{Script=Hangul}/u,
  Zh: /\p{Script=Han}/u,
  Vi: /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i,
};

export function validateCopy(input: unknown, tasks: CopyTask[], values: CopyValues) {
  const raw = objectOf(input);
  const out: Partial<Record<CopyKey, string>> = {};
  for (const { key } of tasks) {
    const { field, locale } = splitKey(key);
    if (typeof raw[key] !== "string") fail(`${key} is missing`);
    const text = normalizeCopy(raw[key]);
    if (!text) fail(`${key} is empty`);
    if (text.length > COPY_LIMITS[field]) fail(`${key} is too long`);
    if (/<\/?[a-z][^>]*>|https?:\/\//i.test(text)) fail(`${key} contains markup or a link`);
    const script = SCRIPTS[locale];
    const source = values[`${field}En`] || values[`${field}Vi`];
    const checkScript = locale === "Vi" ? text.length > 40 : source.length > 12 || !source;
    if (script && checkScript && !script.test(text)) {
      fail(`${key} is not written in the expected language`);
    }
    if (locale === "En" && /[\p{Script=Cyrillic}\p{Script=Hangul}\p{Script=Han}]/u.test(text)) {
      fail(`${key} is not written in the expected language`);
    }
    out[key] = text;
  }
  return out;
}
