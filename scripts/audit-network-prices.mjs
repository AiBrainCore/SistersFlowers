#!/usr/bin/env node
/**
 * Read-only ONE PRICE audit against live Postgres.
 *
 * Usage (Mac — from /Users/Work/SistersFlowers):
 *   node scripts/audit-network-prices.mjs
 *   node scripts/audit-network-prices.mjs > /tmp/sf-price-audit.json
 *
 * Loads secrets/supabase.env, then .env.local, then .env (same as other
 * catalog scripts). Never writes.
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

  if (!process.env.DATABASE_URL?.startsWith("postgres")) {
    throw new Error(
      "DATABASE_URL missing. Put it in secrets/supabase.env or .env.local under /Users/Work/SistersFlowers",
    );
  }

  const prisma = new PrismaClient();
  try {
    await runAudit(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

async function runAudit(prisma) {
  const products = await prisma.product.count();
  const published = await prisma.product.count({ where: { published: true } });
  const cityRows = await prisma.productCityAvailability.count();

  const withCityPrice = await prisma.$queryRawUnsafe(`
    SELECT COUNT(*)::int AS n FROM "ProductCityAvailability"
    WHERE "priceOverride" IS NOT NULL
       OR "priceSm" IS NOT NULL
       OR "priceMd" IS NOT NULL
       OR "priceLg" IS NOT NULL
       OR "priceGrand" IS NOT NULL
  `);

  const mismatches = await prisma.$queryRawUnsafe(`
    SELECT
      p.sku,
      p.slug,
      p."productType",
      p.published,
      c.slug AS city,
      pca.available,
      p.price AS net_price,
      pca."priceOverride" AS city_override,
      p."priceSm" AS net_sm, pca."priceSm" AS city_sm,
      p."priceMd" AS net_md, pca."priceMd" AS city_md,
      p."priceLg" AS net_lg, pca."priceLg" AS city_lg,
      p."priceGrand" AS net_grand, pca."priceGrand" AS city_grand,
      p."compareAtPrice" AS compare_at,
      p."compareAtSm" AS compare_sm,
      p."compareAtMd" AS compare_md,
      p."compareAtLg" AS compare_lg
    FROM "ProductCityAvailability" pca
    JOIN "Product" p ON p.id = pca."productId"
    JOIN "City" c ON c.id = pca."cityId"
    WHERE
      (pca."priceSm" IS NOT NULL AND pca."priceSm" IS DISTINCT FROM p."priceSm")
      OR (pca."priceMd" IS NOT NULL AND pca."priceMd" IS DISTINCT FROM p."priceMd")
      OR (pca."priceLg" IS NOT NULL AND pca."priceLg" IS DISTINCT FROM p."priceLg")
      OR (pca."priceGrand" IS NOT NULL AND pca."priceGrand" IS DISTINCT FROM p."priceGrand")
      OR (pca."priceOverride" IS NOT NULL AND pca."priceOverride" IS DISTINCT FROM p.price)
    ORDER BY p.sku, c.slug
  `);

  const undercuts = await prisma.$queryRawUnsafe(`
    SELECT
      p.sku,
      c.slug AS city,
      p."priceSm" AS net_sm, pca."priceSm" AS city_sm,
      p."priceMd" AS net_md, pca."priceMd" AS city_md,
      p."priceLg" AS net_lg, pca."priceLg" AS city_lg,
      p.price AS net_price, pca."priceOverride" AS city_override
    FROM "ProductCityAvailability" pca
    JOIN "Product" p ON p.id = pca."productId"
    JOIN "City" c ON c.id = pca."cityId"
    WHERE
      (pca."priceSm" IS NOT NULL AND p."priceSm" IS NOT NULL AND pca."priceSm" < p."priceSm")
      OR (pca."priceMd" IS NOT NULL AND p."priceMd" IS NOT NULL AND pca."priceMd" < p."priceMd")
      OR (pca."priceLg" IS NOT NULL AND p."priceLg" IS NOT NULL AND pca."priceLg" < p."priceLg")
      OR (pca."priceOverride" IS NOT NULL AND pca."priceOverride" < p.price)
    ORDER BY p.sku, c.slug
  `);

  const compareAtActive = await prisma.$queryRawUnsafe(`
    SELECT
      p.sku,
      p.slug,
      p.published,
      p.price, p."compareAtPrice",
      p."priceSm", p."compareAtSm",
      p."priceMd", p."compareAtMd",
      p."priceLg", p."compareAtLg"
    FROM "Product" p
    WHERE
      (p."compareAtPrice" IS NOT NULL AND p."compareAtPrice" > p.price)
      OR (p."compareAtSm" IS NOT NULL AND p."priceSm" IS NOT NULL AND p."compareAtSm" > p."priceSm")
      OR (p."compareAtMd" IS NOT NULL AND p."priceMd" IS NOT NULL AND p."compareAtMd" > p."priceMd")
      OR (p."compareAtLg" IS NOT NULL AND p."priceLg" IS NOT NULL AND p."compareAtLg" > p."priceLg")
    ORDER BY p.sku
  `);

  const grandUsed = await prisma.product.count({
    where: { priceGrand: { not: null } },
  });
  const unavailable = await prisma.productCityAvailability.count({
    where: { available: false },
  });

  console.log(
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        timezoneNote: "Interpret business times in Asia/Ho_Chi_Minh",
        counts: {
          products,
          published,
          cityRows,
          cityRowsWithAnyPrice: withCityPrice[0]?.n ?? 0,
          mismatchRows: mismatches.length,
          undercutRows: undercuts.length,
          compareAtSaleBadgeRows: compareAtActive.length,
          productsWithPriceGrand: grandUsed,
          unavailableCityRows: unavailable,
        },
        mismatches,
        undercuts,
        compareAtActive,
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
