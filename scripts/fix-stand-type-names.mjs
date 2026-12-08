/**
 * Fix stand-funeral / stand-congrats products whose AI copy still says
 * "bouquet / basket / giỏ / bó hoa" while productType is a stand.
 *
 * NEVER changes slug (URLs stay stable).
 *
 * Usage:
 *   node --env-file=.env.local scripts/fix-stand-type-names.mjs
 *   APPLY=1 node --env-file=.env.local scripts/fix-stand-type-names.mjs
 *
 * Optional: also rewrite locale JSON sources in the repo:
 *   PATCH_JSON=1 node scripts/fix-stand-type-names.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const APPLY = process.env.APPLY === "1";
const PATCH_JSON = process.env.PATCH_JSON === "1";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const STAND_TYPES = ["stand-funeral", "stand-congrats", "stand-tray"];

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

const JSON_TEXT_FIELDS = [
  "nameEn",
  "nameVi",
  "tagEn",
  "tagVi",
  "blurbEn",
  "blurbVi",
  "storyEn",
  "storyVi",
  "seoTitleEn",
  "seoTitleVi",
  "seoDescriptionEn",
  "seoDescriptionVi",
  "imageAltEn",
  "imageAltVi",
  "nameRu",
  "nameKo",
  "nameZh",
  "tagRu",
  "tagKo",
  "tagZh",
  "blurbRu",
  "blurbKo",
  "blurbZh",
  "storyRu",
  "storyKo",
  "storyZh",
  "seoTitleRu",
  "seoTitleKo",
  "seoTitleZh",
  "seoDescriptionRu",
  "seoDescriptionKo",
  "seoDescriptionZh",
  "imageAltRu",
  "imageAltKo",
  "imageAltZh",
];

function looksLikeWrongForm(product) {
  const blob = TEXT_FIELDS.map((f) => product[f] || "").join("\n");
  return (
    /\bbouquet\b/i.test(blob) ||
    /\bbasket\b/i.test(blob) ||
    /bó hoa/i.test(blob) ||
    /giỏ hoa/i.test(blob) ||
    /букет/i.test(blob) ||
    /корзин/i.test(blob) ||
    /꽃다발/.test(blob) ||
    /꽃바구니/.test(blob) ||
    /花束/.test(blob) ||
    /花篮/.test(blob)
  );
}

/** Rewrite mis-typed form words to stand wording (all storefront locales). */
export function rewriteStandText(value, productType = "") {
  if (!value || typeof value !== "string") return value;
  let out = value;

  // English — longer phrases first (Title Case “Stand” when the match is titled)
  out = out.replace(/\bFlower baskets?\b/gi, (m) =>
    m[0] === "F" ? "Flower Stand" : "flower stand",
  );
  out = out.replace(/\bSympathy baskets?\b/gi, (m) =>
    m[0] === "S" ? "Sympathy Stand" : "sympathy stand",
  );
  out = out.replace(/\bCondolence baskets?\b/gi, (m) =>
    m[0] === "C" ? "Condolence Stand" : "condolence stand",
  );
  out = out.replace(/\bCongratulations baskets?\b/gi, (m) =>
    m[0] === "C" ? "Congratulations Stand" : "congratulations stand",
  );
  out = out.replace(/\bFlower stands?\b/g, "Flower Stand");
  out = out.replace(/\bSympathy stands?\b/g, "Sympathy Stand");
  out = out.replace(/\bCondolence stands?\b/g, "Condolence Stand");
  out = out.replace(/\bCongratulations stands?\b/g, "Congratulations Stand");
  // Mid-title “… Sympathy stand” left lowercase by earlier passes
  out = out.replace(/\bSympathy stand\b/g, "Sympathy Stand");
  out = out.replace(/\bCondolence stand\b/g, "Condolence Stand");
  out = out.replace(/\bFlower stand\b/g, "Flower Stand");
  out = out.replace(/\bCongratulations stand\b/g, "Congratulations Stand");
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
  out = out.replace(/\bbouquets\b/gi, (m) =>
    m[0] === "B" ? "Stands" : "stands",
  );
  out = out.replace(/\bbaskets\b/gi, (m) =>
    m[0] === "B" ? "Stands" : "stands",
  );
  out = out.replace(/\bbouquet\b/gi, (m) =>
    m[0] === "B" ? "Stand" : "stand",
  );
  out = out.replace(/\bbasket\b/gi, (m) =>
    m[0] === "B" ? "Stand" : "stand",
  );

  // Vietnamese
  out = out.replace(/Giỏ hoa/g, "Kệ hoa");
  out = out.replace(/giỏ hoa/g, "kệ hoa");
  out = out.replace(/GIỎ HOA/g, "KỆ HOA");
  out = out.replace(/Bó hoa/g, "Kệ hoa");
  out = out.replace(/bó hoa/g, "kệ hoa");
  out = out.replace(/BÓ HOA/g, "KỆ HOA");

  // Russian
  out = out.replace(/Эта корзина/g, "Этот стенд");
  out = out.replace(/эта корзина/g, "этот стенд");
  out = out.replace(/Этот букет/g, "Этот стенд");
  out = out.replace(/этот букет/g, "этот стенд");
  out = out.replace(/Корзина цветов/g, "Цветочный стенд");
  out = out.replace(/корзина цветов/g, "цветочный стенд");
  out = out.replace(/Корзины/g, "Стенды");
  out = out.replace(/корзины/g, "стенды");
  out = out.replace(/Корзина/g, "Стенд");
  out = out.replace(/корзина/g, "стенд");
  out = out.replace(/Букеты/g, "Стенды");
  out = out.replace(/букеты/g, "стенды");
  out = out.replace(/Букет/g, "Стенд");
  out = out.replace(/букет/g, "стенд");

  // Korean
  out = out.replace(/이 꽃바구니/g, "이 스탠드");
  out = out.replace(/이 꽃다발/g, "이 스탠드");
  out = out.replace(/꽃바구니/g, "스탠드");
  out = out.replace(/꽃다발/g, "스탠드");

  // Chinese
  out = out.replace(/这个花篮/g, "这个花架");
  out = out.replace(/这束花/g, "这个花架");
  out = out.replace(/花篮/g, "花架");
  out = out.replace(/花束/g, "花架");

  // Condolence stands should not keep “congratulations” form labels
  if (productType === "stand-funeral") {
    out = out.replace(/\bCongratulations Stand\b/g, "Condolence Stand");
    out = out.replace(/\bcongratulations stand\b/g, "condolence stand");
    out = out.replace(/\bCongratulatory Stand\b/g, "Condolence Stand");
    out = out.replace(/\bcongratulatory stand\b/g, "condolence stand");
  }

  // Cleanup doubled forms
  out = out.replace(/\bStand stand\b/g, "Stand");
  out = out.replace(/\bstand stand\b/g, "stand");
  out = out.replace(/Kệ hoa kệ hoa/g, "Kệ hoa");
  out = out.replace(/kệ hoa kệ hoa/g, "kệ hoa");
  out = out.replace(/Стенд стенд/g, "Стенд");
  out = out.replace(/стенд стенд/g, "стенд");

  return out;
}

function inferTypeFromSlug(slug = "") {
  if (slug.startsWith("stand-funeral")) return "stand-funeral";
  if (slug.startsWith("stand-congrats")) return "stand-congrats";
  if (slug.startsWith("stand-tray")) return "stand-tray";
  return "";
}

function buildPatch(product, fields = TEXT_FIELDS) {
  const type = product.productType || inferTypeFromSlug(product.slug);
  const patch = {};
  for (const field of fields) {
    const before = product[field] || "";
    const after = rewriteStandText(before, type);
    if (after !== before) patch[field] = after;
  }
  return patch;
}

function patchLocaleJsonFiles() {
  const files = [
    "scripts/data/product-locales/source-en-vi.json",
    "scripts/data/product-locales/translations-ru-ko-zh.json",
    ...Array.from({ length: 12 }, (_, i) =>
      `scripts/data/product-locales/chunks/chunk-${String(i).padStart(2, "0")}-en.json`,
    ),
    ...Array.from({ length: 12 }, (_, i) =>
      `scripts/data/product-locales/chunks/chunk-${String(i).padStart(2, "0")}-ru-ko-zh.json`,
    ),
  ];

  let touchedProducts = 0;
  for (const rel of files) {
    const full = path.join(ROOT, rel);
    let raw;
    try {
      raw = readFileSync(full, "utf8");
    } catch {
      continue;
    }
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) continue;
    let fileChanged = false;
    for (const row of data) {
      const slug = row.slug || "";
      if (!STAND_TYPES.some((t) => slug.startsWith(t))) continue;
      const patch = buildPatch(row, JSON_TEXT_FIELDS);
      if (!Object.keys(patch).length) continue;
      Object.assign(row, patch);
      fileChanged = true;
      touchedProducts += 1;
    }
    if (fileChanged) {
      writeFileSync(full, `${JSON.stringify(data, null, 2)}\n`);
      console.log(`patched ${rel}`);
    }
  }
  console.log(`JSON rows updated (across files, may double-count chunks): ${touchedProducts}`);
}

async function main() {
  if (PATCH_JSON) {
    console.log("PATCH_JSON=1 — rewriting stand rows in locale JSON sources");
    patchLocaleJsonFiles();
  }

  const dbUrl = process.env.DATABASE_URL || "";
  const hasDb =
    dbUrl.startsWith("postgresql://") || dbUrl.startsWith("postgres://");

  if (!hasDb) {
    if (!PATCH_JSON) {
      console.log(
        "No DATABASE_URL. Re-run with PATCH_JSON=1 for locale files, or with --env-file=.env.local for DB dry-run.",
      );
    } else {
      console.log("Skipping DB pass (no valid DATABASE_URL).");
    }
    return;
  }

  const prisma = new PrismaClient();
  try {
    const products = await prisma.product.findMany({
      where: {
        productType: { in: STAND_TYPES },
        published: true,
      },
      orderBy: [{ productType: "asc" }, { sku: "asc" }],
    });

    const targets = products.filter(looksLikeWrongForm);
    console.log(`stand published: ${products.length}`);
    console.log(`copy says basket/bouquet (to fix): ${targets.length}`);
    console.log(`APPLY=${APPLY ? "yes" : "no (dry-run)"}`);
    console.log("slug: NEVER changed\n");

    const renameLog = [];
    let updated = 0;
    for (const p of targets) {
      const patch = buildPatch(p);
      if (!Object.keys(patch).length) {
        console.log(`- skip ${p.sku} ${p.slug} (no text changes)`);
        continue;
      }
      console.log(
        `- ${p.sku}  ${p.slug}  (${p.productType})\n    EN: ${p.nameEn}  →  ${patch.nameEn || p.nameEn}\n    VI: ${p.nameVi}  →  ${patch.nameVi || p.nameVi}`,
      );
      renameLog.push({
        sku: p.sku,
        slug: p.slug,
        productType: p.productType,
        beforeEn: p.nameEn,
        afterEn: patch.nameEn || p.nameEn,
        beforeVi: p.nameVi,
        afterVi: patch.nameVi || p.nameVi,
        fields: Object.keys(patch),
      });
      if (APPLY) {
        await prisma.product.update({
          where: { id: p.id },
          data: {
            ...patch,
            contentSource:
              p.contentSource === "manual" ? "manual" : p.contentSource || "ai",
          },
        });
        updated += 1;
      }
    }

    writeFileSync(
      path.join(ROOT, "scripts/data/fix-stand-type-names.json"),
      `${JSON.stringify({ generatedAt: new Date().toISOString(), apply: APPLY, rows: renameLog }, null, 2)}\n`,
    );

    console.log(
      `\nDone. ${APPLY ? `Updated ${updated}` : `Would update ${targets.length}`}. Slugs untouched.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
