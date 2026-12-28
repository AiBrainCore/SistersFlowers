import { DEFAULT_OPENAI_MODEL } from "@/lib/openai-model";
import { getProductType } from "@/lib/product-types";
import { requestJson } from "./client";
import { COPY_FIELDS, COPY_LIMITS, isStaffOwned, splitKey, type CopyOwnership, type CopyTask, type CopyValues } from "./copy";
import { analysisSchema, copySchema, validateAnalysis, validateCopy, type Analysis } from "./schema";

const visionModel = () => process.env.ENRICH_VISION_MODEL || DEFAULT_OPENAI_MODEL;
const copyModel = () => process.env.ENRICH_COPY_MODEL || DEFAULT_OPENAI_MODEL;
const translateModel = () => process.env.TRANSLATE_MODEL || DEFAULT_OPENAI_MODEL;

const LANGUAGE = { En: "English", Vi: "Vietnamese", Ru: "Russian", Ko: "Korean", Zh: "Simplified Chinese" };

const FIELD_GUIDE = {
  name: "short natural product name",
  tag: "short label of at most 6 words",
  blurb: "1-2 sentence shop description",
  story: "2-4 sentence product story",
  seoTitle: "SEO title, at most 60 characters",
  seoDescription: "meta description, at most 155 characters",
  imageAlt: "descriptive image alt text",
};

export async function analyzeImage(
  jpegBase64: string,
  product: { productType: string; nameEn: string; nameVi: string },
) {
  const type = getProductType(product.productType);
  const raw = await requestJson({
    model: visionModel(),
    name: "catalog_analysis",
    schema: analysisSchema(),
    maxTokens: 800,
    messages: [
      {
        role: "system",
        content:
          "You are a florist photo analyst for Sisters Flowers (Vietnam). Identify only what is clearly visible. Never invent stem counts, hidden flowers, or exact dimensions.",
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: [
              `Analyze this ${type.nameEn.toLowerCase()} photo.`,
              "mainFlowers: 1-3 most visible flowers; use mixed-flowers when no single flower dominates.",
              "secondaryFlowers: other clearly visible flowers or foliage.",
              "colors: 1-3 main colors of the flowers, strongest first. dominantColor is the strongest one.",
              "styles: 1-2 styles. occasions: 1-3 suitable gifting occasions.",
              "wrapping: a short English note about paper, ribbon, box, basket or vase, or an empty string.",
              "confidence: a number from 0 to 1. warnings: short English notes, or an empty list.",
            ].join("\n"),
          },
          { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpegBase64}`, detail: "low" } },
        ],
      },
    ],
  });
  return { analysis: validateAnalysis(raw, product), model: visionModel() };
}

function describeTasks(tasks: CopyTask[]) {
  return Object.fromEntries(
    tasks.map(({ key }) => {
      const { field, locale } = splitKey(key);
      return [key, `${LANGUAGE[locale]}: ${FIELD_GUIDE[field]} (max ${COPY_LIMITS[field]} characters)`];
    }),
  );
}

export async function generateBaseCopy(opts: {
  tasks: CopyTask[];
  values: CopyValues;
  owned: CopyOwnership;
  analysis: Analysis;
  productType: string;
}) {
  const staffCopy: Record<string, string> = {};
  for (const field of COPY_FIELDS) {
    for (const locale of ["En", "Vi"] as const) {
      const key = `${field}${locale}` as const;
      if (isStaffOwned(opts.values, opts.owned, key)) staffCopy[key] = opts.values[key];
    }
  }
  const type = getProductType(opts.productType);
  const raw = await requestJson({
    model: copyModel(),
    name: "catalog_copy",
    schema: copySchema(opts.tasks),
    maxTokens: 2400,
    messages: [
      {
        role: "system",
        content:
          "You write product copy for Sisters Flowers, a flower studio in Da Lat and Da Nang. Write natural shopping language in the requested language. If staff already wrote the same field in the other language, translate that staff text faithfully. Never invent stem counts, sizes, prices, delivery promises, or flowers that are not in the analysis. Avoid keyword stuffing. Plain text only.",
      },
      {
        role: "user",
        content: JSON.stringify({
          productType: { en: type.nameEn, vi: type.nameVi },
          analysis: opts.analysis,
          staffCopy,
          write: describeTasks(opts.tasks),
        }),
      },
    ],
  });
  return validateCopy(raw, opts.tasks, opts.values);
}

export async function translateCopy(tasks: CopyTask[], values: CopyValues) {
  const fields = [...new Set(tasks.map(({ key }) => splitKey(key).field))];
  const source = Object.fromEntries(
    fields.map((field) => [field, { en: values[`${field}En`], vi: values[`${field}Vi`] }]),
  );
  const raw = await requestJson({
    model: translateModel(),
    name: "catalog_translation",
    schema: copySchema(tasks),
    maxTokens: 3000,
    messages: [
      {
        role: "system",
        content:
          "You translate Sisters Flowers product copy into Russian, Korean, and Simplified Chinese. Keep the brand name Sisters Flowers. Translate faithfully in a premium florist tone and do not add new claims. Plain text only.",
      },
      { role: "user", content: JSON.stringify({ source, write: describeTasks(tasks) }) },
    ],
  });
  return validateCopy(raw, tasks, values);
}
