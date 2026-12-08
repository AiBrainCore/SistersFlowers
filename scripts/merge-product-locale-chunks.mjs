#!/usr/bin/env node
/**
 * Merge scripts/data/product-locales/chunks/chunk-*-ru-ko-zh.json
 * into translations-ru-ko-zh.json (stable slug order from source-en-vi.json).
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(ROOT, "scripts/data/product-locales");
const CHUNKS = path.join(DIR, "chunks");
const SOURCE = path.join(DIR, "source-en-vi.json");
const OUT = path.join(DIR, "translations-ru-ko-zh.json");

async function main() {
  const source = JSON.parse(await fs.readFile(SOURCE, "utf8"));
  const order = source.map((row) => row.slug);
  const bySlug = new Map();
  const files = (await fs.readdir(CHUNKS))
    .filter((name) => /^chunk-\d+-ru-ko-zh\.json$/.test(name))
    .sort();
  if (!files.length) {
    console.error("No chunk-*-ru-ko-zh.json files found");
    process.exit(1);
  }
  for (const name of files) {
    const rows = JSON.parse(await fs.readFile(path.join(CHUNKS, name), "utf8"));
    if (!Array.isArray(rows)) {
      console.error("Not an array:", name);
      process.exit(1);
    }
    for (const row of rows) {
      if (!row?.slug) continue;
      bySlug.set(row.slug, row);
    }
    console.log(`· ${name}: ${rows.length}`);
  }
  const missing = order.filter((slug) => !bySlug.has(slug));
  const merged = order.map((slug) => bySlug.get(slug)).filter(Boolean);
  await fs.writeFile(OUT, JSON.stringify(merged, null, 2) + "\n", "utf8");
  console.log(
    JSON.stringify(
      {
        chunks: files.length,
        merged: merged.length,
        expected: order.length,
        missing: missing.length,
        missingSample: missing.slice(0, 10),
      },
      null,
      2,
    ),
  );
  if (missing.length) process.exit(2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
