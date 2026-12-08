/**
 * Fix flower-basket products whose AI names say "bouquet / bó hoa"
 * while productType is flower-basket.
 *
 * NEVER changes slug (URLs stay stable).
 *
 * Usage:
 *   node --env-file=.env.local scripts/fix-basket-bouquet-names.mjs
 *   APPLY=1 node --env-file=.env.local scripts/fix-basket-bouquet-names.mjs
 */
import { PrismaClient } from "@prisma/client";

const APPLY = process.env.APPLY === "1";
const prisma = new PrismaClient();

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

function looksLikeBouquetName(nameEn, nameVi) {
  const en = (nameEn || "").toLowerCase();
  const vi = (nameVi || "").toLowerCase();
  const hasBouquet = /\bbouquet\b/.test(en) || /\bbó hoa\b/.test(vi);
  const hasBasket =
    /\bbasket\b/.test(en) || /\bgiỏ\b/.test(vi) || /lẵng/.test(vi);
  return hasBouquet && !hasBasket;
}

function rewriteText(value, field) {
  if (!value || typeof value !== "string") return value;
  let out = value;

  // English — word boundaries; longer phrases first
  out = out.replace(/\bThis bouquet\b/g, "This basket");
  out = out.replace(/\bthis bouquet\b/g, "this basket");
  out = out.replace(/\bThe bouquet\b/g, "The basket");
  out = out.replace(/\bthe bouquet\b/g, "the basket");
  out = out.replace(/\bA bouquet\b/g, "A basket");
  out = out.replace(/\ba bouquet\b/g, "a basket");
  out = out.replace(/\bbouquet\b/g, "basket");
  out = out.replace(/\bBouquet\b/g, "Basket");
  out = out.replace(/\bBOUQUET\b/g, "BASKET");

  // Vietnamese
  out = out.replace(/Bó hoa/g, "Giỏ hoa");
  out = out.replace(/bó hoa/g, "giỏ hoa");
  out = out.replace(/BÓ HOA/g, "GIỎ HOA");

  // Russian
  out = out.replace(/Этот букет/g, "Эта корзина");
  out = out.replace(/этот букет/g, "эта корзина");
  out = out.replace(/Букет/g, "Корзина");
  out = out.replace(/букет/g, "корзина");

  // Korean
  out = out.replace(/이 꽃다발/g, "이 꽃바구니");
  out = out.replace(/꽃다발/g, "꽃바구니");

  // Chinese
  out = out.replace(/这束花/g, "这个花篮");
  out = out.replace(/花束/g, "花篮");

  // Avoid accidental double forms if already mixed
  out = out.replace(/\bBasket basket\b/g, "Basket");
  out = out.replace(/\bbasket basket\b/g, "basket");
  out = out.replace(/Giỏ hoa giỏ hoa/g, "Giỏ hoa");
  out = out.replace(/giỏ hoa giỏ hoa/g, "giỏ hoa");

  void field;
  return out;
}

function buildPatch(product) {
  const patch = {};
  for (const field of TEXT_FIELDS) {
    const before = product[field] || "";
    const after = rewriteText(before, field);
    if (after !== before) patch[field] = after;
  }
  return patch;
}

async function main() {
  const products = await prisma.product.findMany({
    where: {
      productType: "flower-basket",
      published: true,
    },
    orderBy: { sku: "asc" },
  });

  const targets = products.filter((p) =>
    looksLikeBouquetName(p.nameEn, p.nameVi),
  );

  console.log(`flower-basket published: ${products.length}`);
  console.log(`name says bouquet (to fix): ${targets.length}`);
  console.log(`APPLY=${APPLY ? "yes" : "no (dry-run)"}`);
  console.log("slug: NEVER changed\n");

  let updated = 0;
  for (const p of targets) {
    const patch = buildPatch(p);
    if (!Object.keys(patch).length) {
      console.log(`- skip ${p.sku} ${p.slug} (no text changes)`);
      continue;
    }
    console.log(
      `- ${p.sku}  ${p.slug}\n    EN: ${p.nameEn}  →  ${patch.nameEn || p.nameEn}\n    VI: ${p.nameVi}  →  ${patch.nameVi || p.nameVi}`,
    );
    if (APPLY) {
      await prisma.product.update({
        where: { id: p.id },
        data: {
          ...patch,
          // Keep AI provenance but mark reviewed via contentSource note
          contentSource:
            p.contentSource === "manual" ? "manual" : p.contentSource || "ai",
        },
      });
      updated += 1;
    }
  }

  console.log(
    `\nDone. ${APPLY ? `Updated ${updated}` : `Would update ${targets.length}`}. Slugs untouched.`,
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
