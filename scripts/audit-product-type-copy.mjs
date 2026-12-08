/**
 * Audit every catalog product: title/blurb/story/SEO form words must match productType.
 *
 * Principles (Sisters Flowers):
 *   bouquet        → Bouquet / Bó hoa / Букет / 꽃다발 / 花束
 *   flower-basket  → Basket / Giỏ hoa / Корзина / 꽃바구니 / 花篮
 *   stand-*        → Stand / Kệ hoa / Стенд / 스탠드 / 花架
 *                  (not bouquet/basket as the product form)
 *
 * Usage:
 *   node scripts/audit-product-type-copy.mjs
 *   node --env-file=.env.local scripts/audit-product-type-copy.mjs   # prefer DB if URL set
 *   APPLY=1 node --env-file=.env.local scripts/audit-product-type-copy.mjs  # write fixes
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPLY = process.env.APPLY === "1";
const PATCH_JSON = process.env.PATCH_JSON === "1";

const TEXT_FIELDS = [
  "nameEn",
  "nameVi",
  "nameRu",
  "nameKo",
  "nameZh",
  "tagEn",
  "tagVi",
  "tagRu",
  "tagKo",
  "tagZh",
  "blurbEn",
  "blurbVi",
  "blurbRu",
  "blurbKo",
  "blurbZh",
  "storyEn",
  "storyVi",
  "storyRu",
  "storyKo",
  "storyZh",
  "seoTitleEn",
  "seoTitleVi",
  "seoTitleRu",
  "seoTitleKo",
  "seoTitleZh",
  "seoDescriptionEn",
  "seoDescriptionVi",
  "seoDescriptionRu",
  "seoDescriptionKo",
  "seoDescriptionZh",
  "imageAltEn",
  "imageAltVi",
  "imageAltRu",
  "imageAltKo",
  "imageAltZh",
];

const FORM = {
  bouquet: {
    enOk: [/\bbouquet\b/i],
    enBad: [/\bbasket\b/i, /\bstand\b/i],
    viOk: [/bó hoa/i],
    viBad: [/giỏ hoa/i, /kệ hoa/i],
    ruBad: [/корзин/i, /стенд/i],
    koBad: [/꽃바구니/, /스탠드/],
    zhBad: [/花篮/, /花架/],
  },
  "flower-basket": {
    enOk: [/\bbasket\b/i],
    enBad: [/\bbouquet\b/i, /\bstand\b/i],
    viOk: [/giỏ hoa/i, /lẵng/i],
    viBad: [/bó hoa/i, /kệ hoa/i],
    ruBad: [/букет/i, /стенд/i],
    koBad: [/꽃다발/, /스탠드/],
    zhBad: [/花束/, /花架/],
  },
  stand: {
    enOk: [/\bstand\b/i],
    enBad: [/\bbasket\b/i, /\bbouquet\b/i],
    viOk: [/kệ hoa/i, /kệ\b/i],
    viBad: [/giỏ hoa/i, /bó hoa/i],
    ruBad: [/корзин/i, /букет/i],
    koBad: [/꽃바구니/, /꽃다발/],
    zhBad: [/花篮/, /花束/],
  },
};

function typeFamily(productType) {
  if (productType === "bouquet") return "bouquet";
  if (productType === "flower-basket") return "flower-basket";
  if (
    productType === "stand-funeral" ||
    productType === "stand-congrats" ||
    productType === "stand-tray"
  ) {
    return "stand";
  }
  return productType || "unknown";
}

function inferTypeFromSlug(slug = "") {
  if (slug.startsWith("stand-funeral")) return "stand-funeral";
  if (slug.startsWith("stand-congrats")) return "stand-congrats";
  if (slug.startsWith("stand-tray")) return "stand-tray";
  if (slug.startsWith("basket-") || slug.startsWith("flower-basket")) {
    return "flower-basket";
  }
  if (slug.startsWith("bouquet-")) return "bouquet";
  return "bouquet";
}

function blob(product) {
  return TEXT_FIELDS.map((f) => product[f] || "").join("\n");
}

function findHits(text, patterns) {
  const hits = [];
  for (const re of patterns) {
    if (re.test(text)) hits.push(String(re));
  }
  return hits;
}

function auditProduct(product) {
  const type = product.productType || inferTypeFromSlug(product.slug);
  const family = typeFamily(type);
  const rules = FORM[family];
  if (!rules) {
    return {
      slug: product.slug,
      sku: product.sku,
      productType: type,
      ok: false,
      issues: [`unknown_type:${type}`],
    };
  }

  const text = blob(product);
  const issues = [];

  const badEn = findHits(text, rules.enBad);
  const badVi = findHits(text, rules.viBad || []);
  const badRu = findHits(text, rules.ruBad || []);
  const badKo = findHits(text, rules.koBad || []);
  const badZh = findHits(text, rules.zhBad || []);

  if (badEn.length) issues.push(`en_bad:${badEn.join(",")}`);
  if (badVi.length) issues.push(`vi_bad:${badVi.join(",")}`);
  if (badRu.length) issues.push(`ru_bad:${badRu.join(",")}`);
  if (badKo.length) issues.push(`ko_bad:${badKo.join(",")}`);
  if (badZh.length) issues.push(`zh_bad:${badZh.join(",")}`);

  // Name should mention the correct form when any form word is present
  const name = `${product.nameEn || ""} ${product.nameVi || ""}`;
  const nameHasAnyForm =
    /\b(bouquet|basket|stand)\b/i.test(name) ||
    /bó hoa|giỏ hoa|kệ hoa/i.test(name);
  if (nameHasAnyForm) {
    const nameOk = [...(rules.enOk || []), ...(rules.viOk || [])].some((re) =>
      re.test(name),
    );
    if (!nameOk) issues.push("name_missing_correct_form");
  }

  // Funeral stands titled as congratulations
  if (
    type === "stand-funeral" &&
    /\bcongratulations?\b/i.test(`${product.nameEn || ""} ${product.blurbEn || ""}`)
  ) {
    issues.push("funeral_has_congratulations");
  }

  // Slug prefix vs declared type (when productType known from DB)
  if (product.productType) {
    const inferred = inferTypeFromSlug(product.slug);
    // bouquet-img-* can still be flower-basket historically — flag soft
    if (
      product.productType === "flower-basket" &&
      product.slug.startsWith("bouquet-")
    ) {
      issues.push("slug_bouquet_prefix_but_type_basket");
    }
    if (
      product.productType === "bouquet" &&
      product.slug.startsWith("basket-")
    ) {
      issues.push("slug_basket_prefix_but_type_bouquet");
    }
    if (
      product.productType.startsWith("stand-") &&
      !product.slug.startsWith("stand-")
    ) {
      issues.push("slug_not_stand_prefix");
    }
    void inferred;
  }

  const copyIssues = issues.filter((i) => !i.startsWith("slug_"));
  const slugNotes = issues.filter((i) => i.startsWith("slug_"));
  return {
    slug: product.slug,
    sku: product.sku || null,
    productType: type,
    nameEn: product.nameEn || "",
    nameVi: product.nameVi || "",
    ok: copyIssues.length === 0,
    issues: copyIssues,
    slugNotes,
  };
}

/** Shared rewrites — import-compatible logic inlined to keep one file. */
function rewriteForType(value, productType) {
  if (!value || typeof value !== "string") return value;
  const family = typeFamily(productType);
  let out = value;

  if (family === "flower-basket") {
    out = out.replace(/\bThis bouquet\b/g, "This basket");
    out = out.replace(/\bthis bouquet\b/g, "this basket");
    out = out.replace(/\bThe bouquet\b/g, "The basket");
    out = out.replace(/\bthe bouquet\b/g, "the basket");
    out = out.replace(/\bA bouquet\b/g, "A basket");
    out = out.replace(/\ba bouquet\b/g, "a basket");
    out = out.replace(/\bbouquet\b/gi, (m) =>
      m[0] === "B" ? "Basket" : "basket",
    );
    out = out.replace(/Bó hoa/g, "Giỏ hoa");
    out = out.replace(/bó hoa/g, "giỏ hoa");
    out = out.replace(/Этот букет/g, "Эта корзина");
    out = out.replace(/этот букет/g, "эта корзина");
    out = out.replace(/Букет/g, "Корзина");
    out = out.replace(/букет/g, "корзина");
    out = out.replace(/이 꽃다발/g, "이 꽃바구니");
    out = out.replace(/꽃다발/g, "꽃바구니");
    out = out.replace(/这束花/g, "这个花篮");
    out = out.replace(/花束/g, "花篮");
  }

  if (family === "stand") {
    out = out.replace(/\bFlower baskets?\b/gi, (m) =>
      m[0] === "F" ? "Flower Stand" : "flower stand",
    );
    out = out.replace(/\bSympathy baskets?\b/gi, (m) =>
      m[0] === "S" ? "Sympathy Stand" : "sympathy stand",
    );
    out = out.replace(/\bThis bouquet\b/g, "This stand");
    out = out.replace(/\bthis bouquet\b/g, "this stand");
    out = out.replace(/\bThe bouquet\b/g, "The stand");
    out = out.replace(/\bthe bouquet\b/g, "the stand");
    out = out.replace(/\bA bouquet\b/g, "A stand");
    out = out.replace(/\ba bouquet\b/g, "a stand");
    out = out.replace(/\bThis basket\b/g, "This stand");
    out = out.replace(/\bthis basket\b/g, "this stand");
    out = out.replace(/\bThe basket\b/g, "The stand");
    out = out.replace(/\bthe basket\b/g, "the stand");
    out = out.replace(/\bA basket\b/g, "A stand");
    out = out.replace(/\ba basket\b/g, "a stand");
    out = out.replace(/\bbouquet\b/gi, (m) =>
      m[0] === "B" ? "Stand" : "stand",
    );
    out = out.replace(/\bbasket\b/gi, (m) =>
      m[0] === "B" ? "Stand" : "stand",
    );
    out = out.replace(/Giỏ hoa/g, "Kệ hoa");
    out = out.replace(/giỏ hoa/g, "kệ hoa");
    out = out.replace(/Bó hoa/g, "Kệ hoa");
    out = out.replace(/bó hoa/g, "kệ hoa");
    out = out.replace(/Корзина цветов/g, "Цветочный стенд");
    out = out.replace(/корзина цветов/g, "цветочный стенд");
    out = out.replace(/Корзина/g, "Стенд");
    out = out.replace(/корзина/g, "стенд");
    out = out.replace(/корзиной/g, "стендом");
    out = out.replace(/корзине/g, "стенде");
    out = out.replace(/корзину/g, "стенд");
    out = out.replace(/корзины/g, "стенда");
    out = out.replace(/Корзиной/g, "Стендом");
    out = out.replace(/Корзине/g, "Стенде");
    out = out.replace(/Корзину/g, "Стенд");
    out = out.replace(/Корзины/g, "Стенда");
    out = out.replace(/Букет/g, "Стенд");
    out = out.replace(/букет/g, "стенд");
    out = out.replace(/꽃바구니/g, "스탠드");
    out = out.replace(/꽃다발/g, "스탠드");
    out = out.replace(/花篮/g, "花架");
    out = out.replace(/花束/g, "花架");
    out = out.replace(/\bSympathy stand\b/g, "Sympathy Stand");
    out = out.replace(/\bFlower stand\b/g, "Flower Stand");
    out = out.replace(/\bCondolence stand\b/g, "Condolence Stand");
    if (productType === "stand-funeral") {
      out = out.replace(/\bCongratulations Flower Stand\b/g, "Condolence Flower Stand");
      out = out.replace(/\bCongratulations Stand\b/g, "Condolence Stand");
      out = out.replace(/\bcongratulations stand\b/g, "condolence stand");
      out = out.replace(/\bCongratulations\b/g, "Condolence");
      out = out.replace(/\bcongratulations\b/g, "condolence");
    }
  }

  if (family === "bouquet") {
    out = out.replace(/\bThis basket\b/g, "This bouquet");
    out = out.replace(/\bthis basket\b/g, "this bouquet");
    out = out.replace(/\bThe basket\b/g, "The bouquet");
    out = out.replace(/\bthe basket\b/g, "the bouquet");
    out = out.replace(/\bA basket\b/g, "A bouquet");
    out = out.replace(/\ba basket\b/g, "a bouquet");
    out = out.replace(/\bbasket\b/gi, (m) =>
      m[0] === "B" ? "Bouquet" : "bouquet",
    );
    out = out.replace(/\bThis stand\b/g, "This bouquet");
    out = out.replace(/\bthis stand\b/g, "this bouquet");
    out = out.replace(/\bThe stand\b/g, "The bouquet");
    out = out.replace(/\bthe stand\b/g, "the bouquet");
    out = out.replace(/\bA stand\b/g, "A bouquet");
    out = out.replace(/\ba stand\b/g, "a bouquet");
    // only replace standalone "stand" carefully — skip "outstanding" via word boundary
    out = out.replace(/\bstand\b/gi, (m) =>
      m[0] === "S" ? "Bouquet" : "bouquet",
    );
    out = out.replace(/Giỏ hoa/g, "Bó hoa");
    out = out.replace(/giỏ hoa/g, "bó hoa");
    out = out.replace(/Kệ hoa/g, "Bó hoa");
    out = out.replace(/kệ hoa/g, "bó hoa");
    out = out.replace(/Корзина/g, "Букет");
    out = out.replace(/корзина/g, "букет");
    out = out.replace(/Стенд/g, "Букет");
    out = out.replace(/стенд/g, "букет");
    out = out.replace(/꽃바구니/g, "꽃다발");
    out = out.replace(/스탠드/g, "꽃다발");
    out = out.replace(/花篮/g, "花束");
    out = out.replace(/花架/g, "花束");
  }

  out = out.replace(/\bBasket basket\b/g, "Basket");
  out = out.replace(/\bBouquet bouquet\b/g, "Bouquet");
  out = out.replace(/\bStand stand\b/g, "Stand");
  return out;
}

function buildPatch(product) {
  const type = product.productType || inferTypeFromSlug(product.slug);
  const patch = {};
  for (const field of TEXT_FIELDS) {
    if (!(field in product) && product[field] == null) continue;
    const before = product[field] || "";
    if (typeof before !== "string" || !before) continue;
    const after = rewriteForType(before, type);
    if (after !== before) patch[field] = after;
  }
  return patch;
}

function loadTypeMap() {
  try {
    return JSON.parse(
      readFileSync(path.join(ROOT, "scripts/data/product-type-by-slug.json"), "utf8"),
    );
  } catch {
    return {};
  }
}

function loadLocaleJsonMerged() {
  const typeMap = loadTypeMap();
  const enVi = JSON.parse(
    readFileSync(
      path.join(ROOT, "scripts/data/product-locales/source-en-vi.json"),
      "utf8",
    ),
  );
  const rkz = JSON.parse(
    readFileSync(
      path.join(ROOT, "scripts/data/product-locales/translations-ru-ko-zh.json"),
      "utf8",
    ),
  );
  const bySlug = new Map(rkz.map((r) => [r.slug, r]));
  return enVi.map((row) => ({
    ...row,
    ...(bySlug.get(row.slug) || {}),
    productType: typeMap[row.slug] || inferTypeFromSlug(row.slug),
  }));
}

function patchLocaleJsonFiles() {
  const typeMap = loadTypeMap();
  const files = [
    "scripts/data/product-locales/source-en-vi.json",
    "scripts/data/product-locales/translations-ru-ko-zh.json",
  ];
  let changed = 0;
  for (const rel of files) {
    const full = path.join(ROOT, rel);
    const data = JSON.parse(readFileSync(full, "utf8"));
    let fileChanged = false;
    for (const row of data) {
      const type = typeMap[row.slug] || inferTypeFromSlug(row.slug);
      const patch = buildPatch({ ...row, productType: type });
      if (!Object.keys(patch).length) continue;
      Object.assign(row, patch);
      fileChanged = true;
      changed += 1;
    }
    if (fileChanged) {
      writeFileSync(full, `${JSON.stringify(data, null, 2)}\n`);
      console.log(`patched ${rel}`);
    }
  }
  console.log(`JSON product rows touched: ${changed}`);
}

async function loadFromDb() {
  const url = process.env.DATABASE_URL || "";
  if (!url.startsWith("postgres")) return null;
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const products = await prisma.product.findMany({
      where: { published: true },
      orderBy: [{ productType: "asc" }, { sku: "asc" }],
    });
    return { prisma, products };
  } catch (err) {
    await prisma.$disconnect();
    throw err;
  }
}

async function main() {
  const db = await loadFromDb();
  const source = db ? "database" : "locale-json";
  const products = db ? db.products : loadLocaleJsonMerged();

  const results = products.map(auditProduct);
  const bad = results.filter((r) => !r.ok);
  const byType = {};
  for (const r of results) {
    byType[r.productType] = byType[r.productType] || { total: 0, bad: 0 };
    byType[r.productType].total += 1;
    if (!r.ok) byType[r.productType].bad += 1;
  }

  const outDir = path.join(ROOT, "scripts/data");
  mkdirSync(outDir, { recursive: true });
  const report = {
    generatedAt: new Date().toISOString(),
    source,
    total: results.length,
    ok: results.length - bad.length,
    bad: bad.length,
    byType,
    mismatches: bad,
  };
  writeFileSync(
    path.join(outDir, "audit-product-type-copy.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );

  console.log(`Source: ${source}`);
  console.log(`Total: ${report.total}  OK: ${report.ok}  Mismatch: ${report.bad}`);
  console.log("By type:");
  for (const [t, s] of Object.entries(byType)) {
    console.log(`  ${t}: ${s.bad}/${s.total} mismatched`);
  }
  console.log(`\nReport: scripts/data/audit-product-type-copy.json`);
  if (bad.length) {
    console.log("\nFirst 30 mismatches:");
    for (const row of bad.slice(0, 30)) {
      console.log(
        `- ${row.sku || "—"}  ${row.slug}  (${row.productType})\n    ${row.nameEn}\n    issues: ${row.issues.join("; ")}`,
      );
    }
  }

  if (PATCH_JSON && !db) {
    console.log("\nPATCH_JSON=1 — applying rewrites to locale JSON…");
    patchLocaleJsonFiles();
    const after = loadLocaleJsonMerged().map(auditProduct);
    const still = after.filter((r) => !r.ok);
    console.log(`After JSON patch: ${still.length} still mismatched`);
  }

  if (db && APPLY) {
    let updated = 0;
    for (const p of products) {
      const a = auditProduct(p);
      if (a.ok) continue;
      const patch = buildPatch(p);
      if (!Object.keys(patch).length) continue;
      await db.prisma.product.update({
        where: { id: p.id },
        data: patch,
      });
      updated += 1;
      console.log(`updated ${p.sku} ${p.slug}`);
    }
    console.log(`APPLY done: ${updated} products`);
  } else if (db && !APPLY && bad.length) {
    console.log(
      `\nDry-run only. To write DB fixes: APPLY=1 node --env-file=.env.local scripts/audit-product-type-copy.mjs`,
    );
  }

  if (db) await db.prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
