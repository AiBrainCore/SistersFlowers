import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { bumpShopCatalogCache } from "@/lib/shop-cache";
import { aiAttributeConfidence } from "@/lib/google-merchant/product-facts";
import { chatJsonParams, DEFAULT_OPENAI_MODEL } from "@/lib/openai-model";
import { EXHAUSTED_PREFIX, failedAttempts, formatAttemptError, retryReady } from "./retry";

const VISION_MODEL = process.env.ENRICH_VISION_MODEL || DEFAULT_OPENAI_MODEL;
const TRANSLATE_MODEL = process.env.TRANSLATE_MODEL || DEFAULT_OPENAI_MODEL;
const LOCALE_FIELDS = ["name", "tag", "blurb", "story", "seoTitle", "seoDescription", "imageAlt"] as const;

type QueueProduct = {
  id: string;
  sku: string;
  image: string;
  imageFallback: string;
  imageHash: string | null;
  contentLocked: boolean;
  contentSource: string;
  aiStatus: string;
  aiError: string | null;
  aiProcessedAt: Date | null;
  nameEn: string;
  nameVi: string;
  nameRu: string;
  nameKo: string;
  nameZh: string;
  tagEn: string;
  tagVi: string;
  tagRu: string;
  tagKo: string;
  tagZh: string;
  blurbEn: string;
  blurbVi: string;
  blurbRu: string;
  blurbKo: string;
  blurbZh: string;
  storyEn: string;
  storyVi: string;
  storyRu: string;
  storyKo: string;
  storyZh: string;
  seoTitleEn: string;
  seoTitleVi: string;
  seoTitleRu: string;
  seoTitleKo: string;
  seoTitleZh: string;
  seoDescriptionEn: string;
  seoDescriptionVi: string;
  seoDescriptionRu: string;
  seoDescriptionKo: string;
  seoDescriptionZh: string;
  imageAltEn: string;
  imageAltVi: string;
  imageAltRu: string;
  imageAltKo: string;
  imageAltZh: string;
  analysis: { imageHash: string } | null;
  attributes: Array<{ confidence: number }>;
};

function openaiKey() {
  return process.env.OPENAI_API_KEY?.trim() || "";
}

function missingLocales(product: QueueProduct) {
  return (["Ru", "Ko", "Zh"] as const).some((locale) =>
    LOCALE_FIELDS.some((field) => !String(product[`${field}${locale}`] || "").trim() && String(product[`${field}En`] || product[`${field}Vi`] || "").trim()),
  );
}

function needsVision(product: QueueProduct) {
  if (product.contentLocked) return false;
  if (product.aiStatus === "pending" || product.aiStatus === "error") return true;
  if (!product.analysis) return true;
  return Boolean(product.imageHash && product.analysis.imageHash !== product.imageHash);
}

async function openaiJson(model: string, messages: unknown[], maxTokens: number) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openaiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      ...chatJsonParams(model, maxTokens),
      response_format: { type: "json_object" },
      messages,
    }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message || `OpenAI HTTP ${response.status}`);
  const content = body?.choices?.[0]?.message?.content;
  if (!content) throw new Error("OpenAI returned an empty response");
  return JSON.parse(content) as Record<string, unknown>;
}

async function analyzeImage(imageUrl: string) {
  return openaiJson(
    VISION_MODEL,
    [
      {
        role: "system",
        content:
          "You are a florist photo analyst for Sisters Flowers (Vietnam). Identify only what is clearly visible. Never invent stem counts, hidden flowers, or exact dimensions. Return JSON only.",
      },
      {
        role: "user",
        content: [
          {
            type: "text",
            text:
              "Analyze this bouquet photo. Return JSON with keys: mainFlowers, secondaryFlowers, colors, styles, occasions, arrangementType, wrapping, dominantColor, confidence, warnings.",
          },
          { type: "image_url", image_url: { url: imageUrl, detail: "low" } },
        ],
      },
    ],
    800,
  );
}

async function translateProduct(product: QueueProduct) {
  return openaiJson(
    TRANSLATE_MODEL,
    [
      {
        role: "system",
        content:
          "You translate Sisters Flowers boutique product copy into Russian (ru), Korean (ko), and Simplified Chinese (zh). Keep brand names. Return JSON only with keys: nameRu,nameKo,nameZh,tagRu,tagKo,tagZh,blurbRu,blurbKo,blurbZh,storyRu,storyKo,storyZh,seoTitleRu,seoTitleKo,seoTitleZh,seoDescriptionRu,seoDescriptionKo,seoDescriptionZh,imageAltRu,imageAltKo,imageAltZh.",
      },
      {
        role: "user",
        content: JSON.stringify({
          nameEn: product.nameEn,
          nameVi: product.nameVi,
          tagEn: product.tagEn,
          tagVi: product.tagVi,
          blurbEn: product.blurbEn,
          blurbVi: product.blurbVi,
          storyEn: product.storyEn,
          storyVi: product.storyVi,
          seoTitleEn: product.seoTitleEn,
          seoTitleVi: product.seoTitleVi,
          seoDescriptionEn: product.seoDescriptionEn,
          seoDescriptionVi: product.seoDescriptionVi,
          imageAltEn: product.imageAltEn,
          imageAltVi: product.imageAltVi,
        }),
      },
    ],
    2200,
  );
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function list(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

async function storeAnalysis(product: QueueProduct, imageHash: string, json: Record<string, unknown>) {
  const confidence = aiAttributeConfidence(Number(json.confidence) || 0);
  await prisma.productAnalysis.upsert({
    where: { productId: product.id },
    create: {
      productId: product.id,
      imageHash,
      rawJson: json as Prisma.InputJsonValue,
      mainFlowers: list(json.mainFlowers),
      secondaryFlowers: list(json.secondaryFlowers),
      colors: list(json.colors),
      styles: list(json.styles),
      occasions: list(json.occasions),
      arrangementType: text(json.arrangementType) || "bouquet",
      wrapping: text(json.wrapping),
      confidence,
      warnings: list(json.warnings),
      model: VISION_MODEL,
    },
    update: {
      imageHash,
      rawJson: json as Prisma.InputJsonValue,
      mainFlowers: list(json.mainFlowers),
      secondaryFlowers: list(json.secondaryFlowers),
      colors: list(json.colors),
      styles: list(json.styles),
      occasions: list(json.occasions),
      arrangementType: text(json.arrangementType) || "bouquet",
      wrapping: text(json.wrapping),
      confidence,
      warnings: list(json.warnings),
      model: VISION_MODEL,
    },
  });

  const staffOwns =
    product.contentSource === "manual" ||
    product.attributes.some((row) => row.confidence >= 1);
  if (staffOwns) return;

  const slugs = [
    ...list(json.mainFlowers),
    ...list(json.secondaryFlowers),
    ...list(json.colors),
    ...list(json.styles),
    text(json.arrangementType),
  ].filter(Boolean);
  const attrs = await prisma.catalogAttribute.findMany({
    where: { active: true, slug: { in: [...new Set(slugs)] } },
  });
  await prisma.productAttribute.deleteMany({ where: { productId: product.id } });
  if (attrs.length) {
    await prisma.productAttribute.createMany({
      data: attrs.map((attr) => ({
        productId: product.id,
        attributeId: attr.id,
        confidence,
      })),
    });
  }
}

async function fillMissingTranslations(product: QueueProduct) {
  if (!missingLocales(product) || product.contentLocked) return;
  const translated = await translateProduct(product);
  const data: Record<string, string> = {};
  for (const locale of ["Ru", "Ko", "Zh"] as const) {
    for (const field of LOCALE_FIELDS) {
      const key = `${field}${locale}` as const;
      if (!String(product[key] || "").trim()) {
        const value = text(translated[key]);
        if (value) data[key] = value;
      }
    }
  }
  if (Object.keys(data).length) {
    await prisma.product.update({ where: { id: product.id }, data });
  }
  const next = { ...product, ...data } as QueueProduct;
  const requeued = [next.nameRu, next.nameKo, next.nameZh, next.nameEn, next.nameVi].some((name) => name === "");
  if (requeued && missingLocales(next)) {
    throw new Error("Translation left product fields empty");
  }
}

export async function processCatalogQueue(limit = 5) {
  if (!openaiKey()) return { ok: false, error: "openai_not_configured", processed: 0, failed: 0 };
  const products = (await prisma.product.findMany({
    where: {
      published: true,
      contentLocked: false,
      AND: [{ OR: [{ aiError: null }, { NOT: { aiError: { startsWith: EXHAUSTED_PREFIX } } }] }],
      OR: [
        { aiStatus: { in: ["pending", "error", "processing"] } },
        { analysis: null },
        { nameRu: "" },
        { nameKo: "" },
        { nameZh: "" },
        { nameEn: "" },
        { nameVi: "" },
      ],
    },
    include: {
      analysis: { select: { imageHash: true } },
      attributes: { select: { confidence: true } },
    },
    orderBy: { updatedAt: "asc" },
    take: Math.max(limit * 4, 20),
  })) as QueueProduct[];

  const todo = products
    .filter((product) => retryReady(product) && (needsVision(product) || missingLocales(product)))
    .slice(0, limit);

  let processed = 0;
  let failed = 0;
  for (const product of todo) {
    const retrying = product.aiStatus === "error" || product.aiStatus === "processing";
    const attempt = (retrying ? failedAttempts(product.aiError) : 0) + 1;
    const claimed = await prisma.product.updateMany({
      where: { id: product.id, aiStatus: product.aiStatus },
      data: {
        aiStatus: "processing",
        aiError: formatAttemptError(attempt, "processing"),
        aiProcessedAt: new Date(),
      },
    });
    if (claimed.count !== 1) continue;
    try {
      if (needsVision(product)) {
        const rawUrl = product.imageFallback || product.image;
        const imageUrl = rawUrl.startsWith("http") ? rawUrl : `https://sistersflowers.vn${rawUrl}`;
        const response = await fetch(imageUrl, { signal: AbortSignal.timeout(30_000) });
        if (!response.ok) throw new Error(`image fetch ${response.status}`);
        const bytes = Buffer.from(await response.arrayBuffer());
        const imageHash = createHash("sha256").update(bytes).digest("hex");
        if (product.analysis?.imageHash !== imageHash) {
          const json = await analyzeImage(imageUrl);
          await storeAnalysis(product, imageHash, json);
        }
        await prisma.product.update({
          where: { id: product.id },
          data: { imageHash },
        });
      }
      await fillMissingTranslations(product);
      await prisma.product.update({
        where: { id: product.id },
        data: { aiStatus: "applied", aiError: null, aiProcessedAt: new Date() },
      });
      processed += 1;
    } catch (error) {
      failed += 1;
      await prisma.product.update({
        where: { id: product.id },
        data: {
          aiStatus: "error",
          aiError: formatAttemptError(
            attempt,
            error instanceof Error ? error.message : "catalog queue failed",
          ),
          aiProcessedAt: new Date(),
        },
      });
    }
  }
  if (processed) bumpShopCatalogCache();
  return { ok: failed === 0, processed, failed, queued: todo.length };
}
