/**
 * One paid gpt-6-luna check of the catalog AI prompts. Writes nothing to the database.
 * Usage: npx tsx scripts/check-catalog-ai.ts <photo-url>
 */
import sharp from "sharp";
import { enableDryRun } from "../src/lib/catalog-ai/client";
import { applyCopy, planBaseCopy, planTranslations, readCopy } from "../src/lib/catalog-ai/copy";
import { analyzeImage, generateBaseCopy, translateCopy } from "../src/lib/catalog-ai/prompts";

async function main() {
  const url = process.argv[2];
  if (!url || !process.env.OPENAI_API_KEY) {
    console.error("Usage: OPENAI_API_KEY=... npx tsx scripts/check-catalog-ai.ts <photo-url>");
    process.exit(2);
  }
  enableDryRun();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Photo HTTP ${response.status}`);
  const jpeg = await sharp(Buffer.from(await response.arrayBuffer()))
    .rotate()
    .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
  const product = { productType: "bouquet", nameEn: "Fresh flower bouquet", nameVi: "Bó hoa tươi" };
  const { analysis, model } = await analyzeImage(jpeg.toString("base64"), product);
  let values = readCopy(product);
  const base = planBaseCopy(values, {}, "check");
  const written = await generateBaseCopy({ tasks: base, values, owned: {}, analysis, productType: "bouquet" });
  const next = applyCopy(values, {}, base, written);
  const tasks = planTranslations(next.values, next.owned);
  values = applyCopy(next.values, next.owned, tasks, await translateCopy(tasks, next.values)).values;
  console.log(JSON.stringify({ model, analysis, copy: values }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
