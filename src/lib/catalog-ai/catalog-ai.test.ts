import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { analysisImageSource, ProductImageError, storeProductImage } from "../product-image";
import { budgetDay, classifyApiError, estimateCostMicros } from "./budget";
import { applyCopy, planBaseCopy, planTranslations, readCopy } from "./copy";
import { analysisSchema, validateAnalysis, validateCopy } from "./schema";
import { mergeStaffAttributes, mergeStaffCategories, reconcileCopy } from "./staff-save";

const analysis = {
  mainFlowers: ["rose"],
  secondaryFlowers: ["baby-breath"],
  colors: ["pink", "white"],
  styles: ["romantic"],
  occasions: ["birthday"],
  arrangementType: "bouquet",
  wrapping: "pink paper",
  dominantColor: "pink",
  confidence: 0.9,
  warnings: [],
};

test("analysis accepts only catalog values", () => {
  assert.equal(validateAnalysis(analysis, { productType: "bouquet" }).dominantColor, "pink");
  assert.throws(() => validateAnalysis({ ...analysis, colors: ["Pink"] }, { productType: "bouquet" }));
  assert.throws(() => validateAnalysis({ ...analysis, mainFlowers: [] }, { productType: "bouquet" }));
  assert.throws(() => validateAnalysis({ ...analysis, confidence: 90 }, { productType: "bouquet" }));
  assert.throws(() => validateAnalysis({ ...analysis, confidence: 0.2 }, { productType: "bouquet" }));
  assert.throws(() => validateAnalysis({ ...analysis, arrangementType: "Hand-tied" }, { productType: "bouquet" }));
  assert.deepEqual(validateAnalysis(analysis, { productType: "stand-funeral" }).occasions, ["condolences"]);
  assert.equal(validateAnalysis({ ...analysis, mainFlowers: [] }, { productType: "christmas-tree" }).occasions[0], "christmas");
  const schema = analysisSchema();
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, Object.keys(schema.properties));
});

test("copy validation rejects missing, oversized, or wrong-language text", () => {
  const values = readCopy({ nameEn: "Pink rose bouquet", nameVi: "Bó hoa hồng phấn" });
  const tasks = [{ key: "nameRu" as const, source: "s" }];
  assert.equal(validateCopy({ nameRu: "Букет розовых роз" }, tasks, values).nameRu, "Букет розовых роз");
  assert.throws(() => validateCopy({}, tasks, values));
  assert.throws(() => validateCopy({ nameRu: "Pink rose bouquet" }, tasks, values));
  assert.throws(() => validateCopy({ nameRu: "р".repeat(200) }, tasks, values));
});

test("only missing or AI-owned copy is planned", () => {
  const values = readCopy({ nameEn: "Rose", nameVi: "Hồng", nameRu: "Роза" });
  const base = planBaseCopy(values, {}, "ctx");
  assert.ok(!base.some((task) => task.key === "nameEn" || task.key === "nameVi"));
  assert.ok(base.some((task) => task.key === "blurbEn"));
  const tr = planTranslations(values, {});
  assert.deepEqual(tr.map((task) => task.key), ["nameKo", "nameZh"]);

  const done = applyCopy(values, {}, tr, { nameKo: "장미", nameZh: "玫瑰" });
  assert.equal(planTranslations(done.values, done.owned).length, 0);

  const renamed = { ...done.values, nameEn: "Red rose", nameZh: "红玫瑰" };
  assert.deepEqual(planTranslations(renamed, done.owned).map((task) => task.key), ["nameKo"]);
});

test("a stale form does not erase AI output", () => {
  const opened = readCopy({ nameEn: "Rose", nameVi: "Hồng" });
  const current = { ...opened, nameRu: "Роза" };
  const submitted = { ...opened, tagEn: "Staff tag" };
  const { values } = reconcileCopy(current, submitted, { copy: opened, attributes: [], categories: [] }, {});
  assert.equal(values.nameRu, "Роза");
  assert.equal(values.tagEn, "Staff tag");
});

test("edited attribute and occasion groups become staff choices", () => {
  const kindOf = new Map([["rose", "flower"], ["pink", "color"], ["red", "color"]]);
  const current = [
    { attributeId: "rose", kind: "flower", confidence: 0.8 },
    { attributeId: "pink", kind: "color", confidence: 0.8 },
  ];
  const merged = mergeStaffAttributes({ current, submitted: ["rose", "red"], snapshot: ["rose", "pink"], kindOf, staffGroups: [] });
  assert.deepEqual(merged.staffGroups, ["color"]);
  assert.equal(merged.rows.find((row) => row.attributeId === "rose")?.confidence, 0.8);
  assert.equal(merged.rows.find((row) => row.attributeId === "red")?.confidence, 1);

  const cleared = mergeStaffAttributes({ current, submitted: ["pink"], snapshot: ["rose", "pink"], kindOf, staffGroups: [] });
  assert.deepEqual(cleared.staffGroups, ["flower"]);

  const occasionIds = new Set(["birthday", "romance"]);
  const kept = mergeStaffCategories({ current: ["birthday"], submitted: [], snapshot: [], occasionIds, aiCategories: ["birthday"], staffGroups: [] });
  assert.deepEqual(kept.categoryIds, ["birthday"]);
  const changed = mergeStaffCategories({ current: ["birthday"], submitted: ["romance"], snapshot: ["birthday"], occasionIds, aiCategories: ["birthday"], staffGroups: [] });
  assert.deepEqual(changed.categoryIds, ["romance"]);
  assert.deepEqual(changed.staffGroups, ["occasion"]);
});

test("budget and API error classification", () => {
  assert.equal(budgetDay(new Date("2026-12-28T18:00:00Z")), "2026-12-29");
  assert.equal(estimateCostMicros(1000, 1000), 600);
  assert.equal(classifyApiError(401, "invalid_api_key", ""), "auth");
  assert.equal(classifyApiError(429, "insufficient_quota", ""), "quota");
  assert.equal(classifyApiError(429, "rate_limit_exceeded", ""), "rate_limit");
  assert.equal(classifyApiError(404, "model_not_found", ""), "model");
  assert.equal(classifyApiError(500, "", "server error"), null);
});

test("product photos are stored as a matching WebP and JPEG pair", async () => {
  const bytes = await sharp({ create: { width: 40, height: 60, channels: 3, background: "#f4a" } }).png().toBuffer();
  const stored: string[] = [];
  const result = await storeProductImage({ bytes, slug: "rose", productType: "bouquet" }, async (path, _body, type) => {
    stored.push(type);
    return `https://cdn.test/catalog/${path}`;
  });
  assert.deepEqual(stored, ["image/webp", "image/jpeg"]);
  assert.equal(analysisImageSource(result.image, result.imageFallback), result.imageFallback);
  assert.equal(analysisImageSource("https://cdn.test/new.webp", result.imageFallback), "https://cdn.test/new.webp");
  assert.equal(analysisImageSource("https://x/a/main.webp?v=1", "https://x/a/main.jpg?v=1"), "https://x/a/main.jpg?v=1");
  await assert.rejects(
    storeProductImage({ bytes: Buffer.from("nope"), slug: "x", productType: "bouquet" }, async () => ""),
    (error: unknown) => error instanceof ProductImageError && error.code === "invalid_image",
  );
  await assert.rejects(
    storeProductImage({ bytes, slug: "x", productType: "bouquet" }, async () => { throw new Error("down"); }),
    (error: unknown) => error instanceof ProductImageError && error.code === "storage_failed",
  );
});
