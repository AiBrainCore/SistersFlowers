import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import sharp from "sharp";
import { prisma } from "@/lib/db";
import { bumpShopCatalogCache } from "@/lib/shop-cache";
import { aiAttributeConfidence } from "@/lib/google-merchant/product-facts";
import { analysisImageSource } from "@/lib/product-image";
import { assertQueueOpen, CatalogAiHalt } from "./budget";
import { CatalogAiApiError, openaiKey } from "./client";
import {
  applyCopy,
  generationContext,
  parseOwnership,
  planBaseCopy,
  planTranslations,
  pruneOwnership,
  readCopy,
  type CopyOwnership,
  type CopyTask,
  type CopyValues,
} from "./copy";
import { analyzeImage, generateBaseCopy, translateCopy } from "./prompts";
import { CATALOG_LEASE_MS, formatAttemptError, MAX_CATALOG_ATTEMPTS, retryDelayMs } from "./retry";
import { CatalogAiValidationError, OCCASION_SLUGS, type Analysis } from "./schema";

type Tx = Prisma.TransactionClient;

class LeaseLost extends Error {}
class ImageError extends Error {}

export async function lockCatalogAiState(tx: Tx, productId: string) {
  const rows = await tx.$queryRaw<Array<{ productId: string }>>`
    SELECT "productId" FROM "CatalogAiState" WHERE "productId" = ${productId} FOR UPDATE`;
  if (!rows.length) return null;
  return tx.catalogAiState.findUnique({ where: { productId } });
}

const productInclude = {
  analysis: true,
  attributes: { include: { attribute: true } },
  categories: { include: { category: true } },
} satisfies Prisma.ProductInclude;

type QueueProduct = Prisma.ProductGetPayload<{ include: typeof productInclude }>;

function dueWhere(now: Date): Prisma.CatalogAiStateWhereInput {
  return {
    product: { contentLocked: false },
    OR: [
      { status: { in: ["pending", "error"] }, nextAttemptAt: { lte: now } },
      { status: "processing", leaseUntil: { lt: now } },
    ],
  };
}

async function claim(productId: string, now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const state = await lockCatalogAiState(tx, productId);
    if (!state) return null;
    const due =
      ((state.status === "pending" || state.status === "error") && state.nextAttemptAt <= now) ||
      (state.status === "processing" && (!state.leaseUntil || state.leaseUntil < now));
    if (!due) return null;
    const product = await tx.product.findUnique({ where: { id: productId }, include: productInclude });
    if (!product || product.contentLocked) return null;
    if (state.attempts >= MAX_CATALOG_ATTEMPTS) {
      const message = state.lastError || "Processing was interrupted";
      await tx.catalogAiState.update({
        where: { productId },
        data: { status: "failed", leaseToken: null, leaseUntil: null, errorCode: state.errorCode || "interrupted", lastError: message },
      });
      await tx.product.update({
        where: { id: productId },
        data: { aiStatus: "error", aiError: formatAttemptError(MAX_CATALOG_ATTEMPTS, message), aiProcessedAt: now },
      });
      return null;
    }
    const token = randomUUID();
    const attempts = state.attempts + 1;
    const claimed = await tx.catalogAiState.update({
      where: { productId },
      data: {
        status: "processing",
        attempts,
        leaseToken: token,
        leaseUntil: new Date(now.getTime() + CATALOG_LEASE_MS),
      },
    });
    await tx.product.update({
      where: { id: productId },
      data: { aiStatus: "processing", aiError: null, aiProcessedAt: now },
    });
    return { state: claimed, product, token };
  });
}

/** Run writes only while this worker still holds the lease. */
async function withLease<T>(productId: string, token: string, fn: (tx: Tx) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    const state = await lockCatalogAiState(tx, productId);
    if (!state || state.leaseToken !== token) throw new LeaseLost();
    return fn(tx);
  });
}

async function loadImage(product: QueueProduct) {
  const raw = analysisImageSource(product.image, product.imageFallback);
  if (!raw) throw new ImageError("Product has no photo");
  const url = raw.startsWith("http") ? raw : `https://sistersflowers.vn${raw}`;
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  } catch (error) {
    throw new ImageError(`Photo download failed: ${error instanceof Error ? error.message : "network error"}`);
  }
  if (!response.ok) throw new ImageError(`Photo download failed with HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  return { bytes, hash };
}

async function visionJpeg(bytes: Buffer) {
  try {
    const jpeg = await sharp(bytes, { failOn: "error" })
      .rotate()
      .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
    return jpeg.toString("base64");
  } catch {
    throw new ImageError("Photo could not be read");
  }
}

function storedAnalysis(row: NonNullable<QueueProduct["analysis"]>): Analysis {
  const raw = (row.rawJson && typeof row.rawJson === "object" ? row.rawJson : {}) as Record<string, unknown>;
  return {
    mainFlowers: row.mainFlowers,
    secondaryFlowers: row.secondaryFlowers,
    colors: row.colors,
    styles: row.styles,
    occasions: row.occasions,
    arrangementType: row.arrangementType,
    wrapping: row.wrapping,
    dominantColor: typeof raw.dominantColor === "string" ? raw.dominantColor : row.colors[0] || "",
    confidence: row.confidence,
    warnings: row.warnings,
  };
}

async function saveAnalysis(tx: Tx, productId: string, imageHash: string, analysis: Analysis, model: string) {
  const data = {
    imageHash,
    rawJson: analysis as unknown as Prisma.InputJsonValue,
    mainFlowers: analysis.mainFlowers,
    secondaryFlowers: analysis.secondaryFlowers,
    colors: analysis.colors,
    styles: analysis.styles,
    occasions: analysis.occasions,
    arrangementType: analysis.arrangementType,
    wrapping: analysis.wrapping,
    confidence: aiAttributeConfidence(analysis.confidence),
    warnings: analysis.warnings,
    model,
  };
  await tx.productAnalysis.upsert({ where: { productId }, create: { productId, ...data }, update: data });
  await tx.product.update({ where: { id: productId }, data: { imageHash } });
}

async function applyAttributes(tx: Tx, product: QueueProduct, analysis: Analysis, staffGroups: string[]) {
  const wanted: Record<string, string[]> = {
    flower: [...analysis.mainFlowers, ...analysis.secondaryFlowers],
    color: analysis.colors,
    style: analysis.styles,
    arrangement: analysis.arrangementType === "other" ? [] : [analysis.arrangementType],
  };
  const catalog = await tx.catalogAttribute.findMany({ where: { active: true } });
  const confidence = aiAttributeConfidence(analysis.confidence);
  for (const [kind, slugs] of Object.entries(wanted)) {
    const current = product.attributes.filter((row) => row.attribute.kind === kind);
    if (staffGroups.includes(kind) || current.some((row) => row.confidence >= 1)) continue;
    const ids = catalog.filter((attr) => attr.kind === kind && slugs.includes(attr.slug)).map((attr) => attr.id);
    await tx.productAttribute.deleteMany({
      where: { productId: product.id, attributeId: { in: current.map((row) => row.attributeId) } },
    });
    if (ids.length) {
      await tx.productAttribute.createMany({
        data: ids.map((attributeId) => ({ productId: product.id, attributeId, confidence })),
        skipDuplicates: true,
      });
    }
  }
}

async function applyOccasions(
  tx: Tx,
  product: QueueProduct,
  analysis: Analysis,
  state: { staffGroups: string[]; aiCategories: string[] },
) {
  const current = product.categories.filter((row) => OCCASION_SLUGS.includes(row.category.slug));
  const staffChose = current.some((row) => !state.aiCategories.includes(row.categoryId));
  if (state.staffGroups.includes("occasion") || staffChose) return;
  const categories = await tx.category.findMany({
    where: { slug: { in: analysis.occasions }, active: true },
    select: { id: true },
  });
  await tx.productCategory.deleteMany({
    where: { productId: product.id, categoryId: { in: current.map((row) => row.categoryId) } },
  });
  const ids = categories.map((row) => row.id);
  if (ids.length) {
    await tx.productCategory.createMany({
      data: ids.map((categoryId) => ({ productId: product.id, categoryId })),
      skipDuplicates: true,
    });
  }
  await tx.catalogAiState.update({ where: { productId: product.id }, data: { aiCategories: ids } });
}

async function saveCopy(
  productId: string,
  token: string,
  values: CopyValues,
  owned: CopyOwnership,
  tasks: CopyTask[],
  written: Partial<CopyValues>,
) {
  const next = applyCopy(values, owned, tasks, written);
  const data = Object.fromEntries(tasks.map(({ key }) => [key, next.values[key]]));
  await withLease(productId, token, async (tx) => {
    await tx.product.update({ where: { id: productId }, data });
    await tx.catalogAiState.update({ where: { productId }, data: { copy: next.owned as Prisma.InputJsonValue } });
  });
  return next;
}

async function runProduct(job: NonNullable<Awaited<ReturnType<typeof claim>>>) {
  const { product, state, token } = job;
  const image = await loadImage(product);
  let analysis: Analysis;
  if (product.analysis && product.analysis.imageHash === image.hash) {
    analysis = storedAnalysis(product.analysis);
    if (product.imageHash !== image.hash) {
      await withLease(product.id, token, (tx) =>
        tx.product.update({ where: { id: product.id }, data: { imageHash: image.hash } }),
      );
    }
  } else {
    const result = await analyzeImage(await visionJpeg(image.bytes), product);
    analysis = result.analysis;
    await withLease(product.id, token, (tx) => saveAnalysis(tx, product.id, image.hash, analysis, result.model));
  }

  if (state.mode === "full") {
    await withLease(product.id, token, async (tx) => {
      await applyAttributes(tx, product, analysis, state.staffGroups);
      await applyOccasions(tx, product, analysis, state);
    });

    let values = readCopy(product);
    let owned = pruneOwnership(values, parseOwnership(state.copy));
    const context = generationContext(values, owned, { productType: product.productType, imageHash: image.hash });
    const base = planBaseCopy(values, owned, context);
    if (base.length) {
      const written = await generateBaseCopy({ tasks: base, values, owned, analysis, productType: product.productType });
      ({ values, owned } = await saveCopy(product.id, token, values, owned, base, written));
    }
    const translations = planTranslations(values, owned);
    if (translations.length) {
      const written = await translateCopy(translations, values);
      ({ values, owned } = await saveCopy(product.id, token, values, owned, translations, written));
    }
  }

  await withLease(product.id, token, async (tx) => {
    await tx.catalogAiState.update({
      where: { productId: product.id },
      data: { status: "done", attempts: 0, leaseToken: null, leaseUntil: null, errorCode: null, lastError: null },
    });
    await tx.product.update({
      where: { id: product.id },
      data: { aiStatus: "applied", aiError: null, aiProcessedAt: new Date() },
    });
  });
}

function errorCode(error: unknown) {
  if (error instanceof ImageError) return "image";
  if (error instanceof CatalogAiValidationError) return "validation";
  if (error instanceof CatalogAiApiError) return "api";
  return "internal";
}

async function failProduct(productId: string, token: string, attempts: number, error: unknown) {
  const message = (error instanceof Error ? error.message : "Catalog processing failed").slice(0, 400);
  const exhausted = attempts >= MAX_CATALOG_ATTEMPTS;
  const now = new Date();
  await withLease(productId, token, async (tx) => {
    await tx.catalogAiState.update({
      where: { productId },
      data: {
        status: exhausted ? "failed" : "error",
        nextAttemptAt: new Date(now.getTime() + retryDelayMs(attempts)),
        leaseToken: null,
        leaseUntil: null,
        errorCode: errorCode(error),
        lastError: message,
      },
    });
    await tx.product.update({
      where: { id: productId },
      data: { aiStatus: "error", aiError: formatAttemptError(attempts, message), aiProcessedAt: now },
    });
  });
  return message;
}

/** Put the product back without using up an attempt. */
async function releaseProduct(productId: string, token: string, attempts: number) {
  await withLease(productId, token, async (tx) => {
    await tx.catalogAiState.update({
      where: { productId },
      data: { status: "pending", attempts: Math.max(0, attempts - 1), nextAttemptAt: new Date(), leaseToken: null, leaseUntil: null },
    });
    await tx.product.update({ where: { id: productId }, data: { aiStatus: "pending", aiError: null } });
  });
}

export async function processCatalogQueue(limit = 5, opts: { productId?: string } = {}) {
  if (!openaiKey()) return { ok: false, error: "openai_not_configured", processed: 0, failed: 0, queued: 0 };
  const where = { ...dueWhere(new Date()), ...(opts.productId ? { productId: opts.productId } : {}) };
  const candidates = await prisma.catalogAiState.findMany({
    where,
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    select: { productId: true },
  });
  if (!candidates.length) return { ok: true, processed: 0, failed: 0, queued: 0 };
  try {
    await assertQueueOpen();
  } catch (error) {
    if (error instanceof CatalogAiHalt) {
      return { ok: false, error: error.reason, processed: 0, failed: 0, queued: candidates.length };
    }
    throw error;
  }

  let processed = 0;
  const errors: Array<{ sku: string; code: string; message: string }> = [];
  let halted: string | undefined;
  for (const { productId } of candidates) {
    const job = await claim(productId);
    if (!job) continue;
    try {
      await runProduct(job);
      processed += 1;
    } catch (error) {
      if (error instanceof LeaseLost) continue;
      try {
        if (error instanceof CatalogAiHalt) {
          await releaseProduct(productId, job.token, job.state.attempts);
          halted = error.reason;
          console.warn("[catalog-queue] halted", error.reason, error.message);
          break;
        }
        const message = await failProduct(productId, job.token, job.state.attempts, error);
        errors.push({ sku: job.product.sku, code: errorCode(error), message });
        console.error("[catalog-queue]", job.product.sku, errorCode(error), message);
      } catch (inner) {
        if (!(inner instanceof LeaseLost)) throw inner;
      }
    }
  }
  if (processed) {
    try {
      bumpShopCatalogCache();
    } catch (error) {
      console.warn("[catalog-queue] cache refresh skipped", error instanceof Error ? error.message : error);
    }
  }
  return {
    ok: errors.length === 0 && !halted,
    ...(halted ? { error: halted } : {}),
    processed,
    failed: errors.length,
    queued: candidates.length,
    ...(errors.length ? { errors } : {}),
  };
}

/** Queue a product again from the start. */
export async function requeueCatalogAi(tx: Tx, productId: string) {
  await tx.catalogAiState.update({
    where: { productId },
    data: { status: "pending", attempts: 0, nextAttemptAt: new Date(), leaseToken: null, leaseUntil: null, errorCode: null, lastError: null },
  });
  await tx.product.update({ where: { id: productId }, data: { aiStatus: "pending", aiError: null } });
}
