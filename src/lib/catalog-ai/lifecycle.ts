import type { Prisma } from "@prisma/client";
import type { Product } from "@/data/products";
import type { Locale } from "@/i18n/config";
import { prisma } from "@/lib/db";
import {
  COPY_KEYS,
  generationContext,
  parseOwnership,
  planBaseCopy,
  planTranslations,
  readCopy,
  splitKey,
  type CopyValues,
} from "./copy";
import { lockCatalogAiState, requeueCatalogAi } from "./queue";
import { OCCASION_SLUGS } from "./schema";
import { mergeStaffAttributes, mergeStaffCategories, reconcileCopy, type FormSnapshot } from "./staff-save";

type Tx = Prisma.TransactionClient;

export async function enrollCatalogAi(tx: Tx, productId: string, locked: boolean) {
  await tx.catalogAiState.create({
    data: { productId, mode: "full", status: locked ? "done" : "pending" },
  });
}

/** A replaced photo on a product created before automation only refreshes its analysis. */
export async function enrollImageRefresh(tx: Tx, productId: string) {
  await tx.catalogAiState.upsert({
    where: { productId },
    create: { productId, mode: "image" },
    update: {},
  });
  await requeueCatalogAi(tx, productId);
}

export async function retryCatalogAi(productId: string) {
  return prisma.$transaction(async (tx) => {
    const state = await lockCatalogAiState(tx, productId);
    if (!state) return false;
    const product = await tx.product.findUnique({ where: { id: productId }, select: { contentLocked: true } });
    if (!product || product.contentLocked) return false;
    if (state.status === "processing" && state.leaseUntil && state.leaseUntil > new Date()) return false;
    await requeueCatalogAi(tx, productId);
    return true;
  });
}

export function buildFormSnapshot(
  product: Product,
  attributes: Array<{ id: string; slug: string }>,
): FormSnapshot {
  const maps = {
    name: product.names,
    tag: product.tags,
    blurb: product.blurb,
    story: product.story,
    seoTitle: product.seoTitle,
    seoDescription: product.seoDescription,
    imageAlt: product.imageAlt,
  };
  const copy: FormSnapshot["copy"] = {};
  for (const key of COPY_KEYS) {
    const { field, locale } = splitKey(key);
    copy[key] = maps[field]?.[locale.toLowerCase() as Locale] || "";
  }
  const selected = new Set((product.attributes || []).map((row) => row.slug));
  return {
    copy,
    attributes: attributes.filter((row) => selected.has(row.slug)).map((row) => row.id),
    categories: (product.categories || []).map((row) => row.id),
  };
}

/**
 * Save a staff edit of an enrolled product without overwriting staff choices
 * or discarding AI output written while the form was open.
 */
export async function saveEnrolledProduct(opts: {
  productId: string;
  data: Prisma.ProductUncheckedUpdateInput;
  copy: CopyValues;
  attributeIds: string[];
  categoryIds: string[];
  snapshot: FormSnapshot | null;
  contentLocked: boolean;
}) {
  return prisma.$transaction(
    async (tx) => {
      const state = await lockCatalogAiState(tx, opts.productId);
      if (!state) throw new Error("Catalog AI state is missing");
      const current = await tx.product.findUniqueOrThrow({
        where: { id: opts.productId },
        include: { attributes: { include: { attribute: true } }, categories: true },
      });
      const imageChanged = typeof opts.data.image === "string" && opts.data.image !== current.image;

      if (state.mode !== "full") {
        await tx.product.update({ where: { id: opts.productId }, data: { ...opts.data, ...opts.copy } });
        await tx.productCategory.deleteMany({ where: { productId: opts.productId } });
        if (opts.categoryIds.length) {
          await tx.productCategory.createMany({
            data: opts.categoryIds.map((categoryId) => ({ productId: opts.productId, categoryId })),
          });
        }
        await tx.productAttribute.deleteMany({ where: { productId: opts.productId } });
        if (opts.attributeIds.length) {
          await tx.productAttribute.createMany({
            data: opts.attributeIds.map((attributeId) => ({ productId: opts.productId, attributeId, confidence: 1 })),
          });
        }
        if (opts.contentLocked) {
          if (state.status !== "done") {
            await tx.catalogAiState.update({
              where: { productId: opts.productId },
              data: { status: "pending", leaseToken: null, leaseUntil: null },
            });
          }
          return { queued: false };
        }
        const again =
          imageChanged ||
          ["error", "failed", "processing"].includes(state.status) ||
          (current.contentLocked && state.status !== "done");
        if (again) await requeueCatalogAi(tx, opts.productId);
        return { queued: again || state.status === "pending" };
      }

      const before = readCopy(current);
      const { values, owned } = reconcileCopy(before, opts.copy, opts.snapshot, parseOwnership(state.copy));

      const catalog = await tx.catalogAttribute.findMany({ select: { id: true, kind: true } });
      const attributes = mergeStaffAttributes({
        current: current.attributes.map((row) => ({
          attributeId: row.attributeId,
          kind: row.attribute.kind,
          confidence: row.confidence,
        })),
        submitted: opts.attributeIds,
        snapshot: opts.snapshot?.attributes ?? null,
        kindOf: new Map(catalog.map((row) => [row.id, row.kind])),
        staffGroups: state.staffGroups,
      });
      const occasionRows = await tx.category.findMany({ where: { slug: { in: OCCASION_SLUGS } }, select: { id: true } });
      const categories = mergeStaffCategories({
        current: current.categories.map((row) => row.categoryId),
        submitted: opts.categoryIds,
        snapshot: opts.snapshot?.categories ?? null,
        occasionIds: new Set(occasionRows.map((row) => row.id)),
        aiCategories: state.aiCategories,
        staffGroups: attributes.staffGroups,
      });

      const productType = typeof opts.data.productType === "string" ? opts.data.productType : current.productType;
      await tx.product.update({ where: { id: opts.productId }, data: { ...opts.data, ...values } });
      await tx.productAttribute.deleteMany({ where: { productId: opts.productId } });
      if (attributes.rows.length) {
        await tx.productAttribute.createMany({
          data: attributes.rows.map((row) => ({
            productId: opts.productId,
            attributeId: row.attributeId,
            confidence: row.confidence,
          })),
        });
      }
      await tx.productCategory.deleteMany({ where: { productId: opts.productId } });
      if (categories.categoryIds.length) {
        await tx.productCategory.createMany({
          data: categories.categoryIds.map((categoryId) => ({ productId: opts.productId, categoryId })),
        });
      }
      await tx.catalogAiState.update({
        where: { productId: opts.productId },
        data: {
          copy: owned as Prisma.InputJsonValue,
          aiCategories: categories.aiCategories,
          staffGroups: categories.staffGroups,
        },
      });

      if (opts.contentLocked) {
        await tx.catalogAiState.update({
          where: { productId: opts.productId },
          data: { status: "done", attempts: 0, leaseToken: null, leaseUntil: null, errorCode: null, lastError: null },
        });
        await tx.product.update({ where: { id: opts.productId }, data: { aiStatus: "skipped", aiError: null } });
        return { queued: false };
      }

      const context = generationContext(values, owned, { productType, imageHash: current.imageHash || "" });
      const copyChanged = COPY_KEYS.some((key) => values[key] !== before[key]);
      const needsWork =
        imageChanged ||
        !current.imageHash ||
        current.contentLocked ||
        productType !== current.productType ||
        state.status !== "done" ||
        (copyChanged && (planBaseCopy(values, owned, context).length > 0 || planTranslations(values, owned).length > 0));
      if (needsWork) await requeueCatalogAi(tx, opts.productId);
      return { queued: needsWork };
    },
    { timeout: 15_000 },
  );
}
