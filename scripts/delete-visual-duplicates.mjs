#!/usr/bin/env node
/**
 * Hard-delete catalog products that were already identified as visual dupes
 * (scripts/data/visual-duplicate-pairs.json). Prefer after unpublish.
 *
 * Retired duplicate slugs use normal storefront product lookup (404 when absent).
 * Order line items keep historical slug text (no FK to Product).
 *
 * Mac (/Users/Work/SistersFlowers):
 *   node scripts/delete-visual-duplicates.mjs
 *   DELETE_VISUAL_DUPES_APPLY=1 node scripts/delete-visual-duplicates.mjs
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPLY = process.env.DELETE_VISUAL_DUPES_APPLY === "1";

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

async function main() {
  await loadEnvFile(path.join(ROOT, "secrets/supabase.env"));
  await loadEnvFile(path.join(ROOT, ".env.local"));
  await loadEnvFile(path.join(ROOT, ".env"));

  if (!process.env.DATABASE_URL?.startsWith("postgres")) {
    throw new Error(
      "DATABASE_URL missing. Put it in secrets/supabase.env or .env.local under /Users/Work/SistersFlowers",
    );
  }

  const pairs = JSON.parse(
    await fs.readFile(
      path.join(ROOT, "scripts/data/visual-duplicate-pairs.json"),
      "utf8",
    ),
  );
  const dropSlugs = pairs.map((p) => p.drop);

  const prisma = new PrismaClient();
  try {
    const rows = await prisma.product.findMany({
      where: { slug: { in: dropSlugs } },
      select: {
        id: true,
        slug: true,
        sku: true,
        published: true,
        nameEn: true,
        price: true,
      },
    });
    const bySlug = new Map(rows.map((r) => [r.slug, r]));

    console.log(
      `Drop candidates ${dropSlugs.length} · found in DB ${rows.length} · apply=${APPLY}`,
    );
    for (const pair of pairs) {
      const drop = bySlug.get(pair.drop);
      if (!drop) {
        console.log(`SKIP ${pair.drop} (already gone) → keep ${pair.keep}`);
        continue;
      }
      console.log(
        `DELETE ${drop.slug} sku=${drop.sku} published=${drop.published} price=${drop.price} → keep ${pair.keep}`,
      );
    }

    if (!APPLY) {
      console.log(
        "\nDry-run only. Set DELETE_VISUAL_DUPES_APPLY=1 to hard-delete drops.",
      );
      return;
    }

    let deleted = 0;
    for (const pair of pairs) {
      const drop = bySlug.get(pair.drop);
      if (!drop) continue;
      await prisma.product.delete({ where: { id: drop.id } });
      deleted += 1;
    }
    console.log(`\nDeleted ${deleted} duplicate products.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
