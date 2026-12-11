#!/usr/bin/env node
/**
 * Read-only ONE PRICE audit against live Postgres.
 *
 * After Phase 4B, city override / compareAt / priceGrand columns are gone.
 * This audit checks network Product prices + city assortment only.
 *
 * Mac (/Users/Work/SistersFlowers):
 *   node scripts/audit-network-prices.mjs | jq '{products,published,cityHidden}'
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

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

  const url = process.env.DATABASE_URL || "";
  if (!url.startsWith("postgres")) {
    console.error(
      "DATABASE_URL missing or not postgres. Load Mac secrets/supabase.env first.",
    );
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const [products, published, cityHidden, zeroPrice, ladderMissing] =
      await Promise.all([
        prisma.product.count(),
        prisma.product.count({ where: { published: true } }),
        prisma.productCityAvailability.count({ where: { available: false } }),
        prisma.product.count({
          where: { published: true, price: { lte: 0 } },
        }),
        prisma.$queryRawUnsafe(`
          SELECT COUNT(*)::int AS n
          FROM "Product" p
          WHERE p.published = true
            AND p."productType" IN ('bouquet', 'christmas-tree')
            AND COALESCE(p."priceSm", 0) <= 0
            AND COALESCE(p."priceMd", 0) <= 0
            AND COALESCE(p."priceLg", 0) <= 0
        `),
      ]);

    const out = {
      phase: "4B-post-drop",
      products,
      published,
      cityHidden,
      publishedZeroListPrice: zeroPrice,
      ladderPublishedWithoutSizePrices: ladderMissing[0]?.n ?? 0,
      note: "City price overrides + compareAt* + priceGrand columns dropped. Promotions own sale badges.",
    };
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
