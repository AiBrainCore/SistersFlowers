#!/usr/bin/env node
/**
 * Apply Ru/Ko/Zh product copy from
 *   scripts/data/product-locales/translations-ru-ko-zh.json
 * onto Product rows matched by slug.
 *
 * Requires DATABASE_URL.
 *
 *   TRANSLATE_APPLY=1 node scripts/apply-product-locale-json.mjs
 *   TRANSLATE_DRY_RUN=1 TRANSLATE_LIMIT=5 node scripts/apply-product-locale-json.mjs
 *   TRANSLATE_FORCE=1 …   # overwrite non-empty Ru/Ko/Zh
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(
  ROOT,
  "scripts/data/product-locales/translations-ru-ko-zh.json",
);
const DRY_RUN = process.env.TRANSLATE_DRY_RUN === "1";
const APPLY = process.env.TRANSLATE_APPLY === "1";
const FORCE = process.env.TRANSLATE_FORCE === "1";
const LIMIT = process.env.TRANSLATE_LIMIT
  ? Number(process.env.TRANSLATE_LIMIT)
  : null;

const FIELDS = [
  "name",
  "tag",
  "blurb",
  "story",
  "seoTitle",
  "seoDescription",
  "imageAlt",
];
const LOCALES = ["Ru", "Ko", "Zh"];

async function loadEnvFile(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith("'") && val.endsWith("'")) ||
        (val.startsWith('"') && val.endsWith('"'))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    /* optional */
  }
}

function needsUpdate(row, payload) {
  if (FORCE) return true;
  return LOCALES.some((loc) =>
    FIELDS.some((base) => {
      const key = `${base}${loc}`;
      const incoming = String(payload[key] || "").trim();
      if (!incoming) return false;
      return !String(row[key] || "").trim();
    }),
  );
}

async function main() {
  await loadEnvFile(path.join(ROOT, ".env.local"));
  await loadEnvFile(path.join(ROOT, ".env"));
  await loadEnvFile(path.join(ROOT, "secrets", "supabase.env"));

  if (!process.env.DATABASE_URL) {
    console.error("Missing DATABASE_URL");
    process.exit(1);
  }
  if (!APPLY && !DRY_RUN) {
    console.error("Set TRANSLATE_APPLY=1 or TRANSLATE_DRY_RUN=1");
    process.exit(1);
  }

  const translations = JSON.parse(await fs.readFile(DATA, "utf8"));
  if (!Array.isArray(translations)) {
    console.error("Expected array in", DATA);
    process.exit(1);
  }

  const prisma = new PrismaClient();
  let updated = 0;
  let skipped = 0;
  let missing = 0;

  try {
    const list = LIMIT ? translations.slice(0, LIMIT) : translations;
    for (const payload of list) {
      const slug = String(payload.slug || "").trim();
      if (!slug) continue;
      const row = await prisma.product.findUnique({ where: { slug } });
      if (!row) {
        missing += 1;
        console.warn(`· missing slug ${slug}`);
        continue;
      }
      if (!needsUpdate(row, payload)) {
        skipped += 1;
        continue;
      }
      const data = {};
      for (const base of FIELDS) {
        for (const loc of LOCALES) {
          const key = `${base}${loc}`;
          const incoming = String(payload[key] || "").trim();
          if (!incoming) continue;
          if (FORCE || !String(row[key] || "").trim()) {
            data[key] = incoming;
          }
        }
      }
      if (!Object.keys(data).length) {
        skipped += 1;
        continue;
      }
      process.stdout.write(`· ${slug} (+${Object.keys(data).length} fields)\n`);
      if (DRY_RUN) {
        updated += 1;
        continue;
      }
      await prisma.product.update({ where: { id: row.id }, data });
      updated += 1;
    }
    console.log(
      JSON.stringify({ updated, skipped, missing, total: list.length }, null, 2),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
