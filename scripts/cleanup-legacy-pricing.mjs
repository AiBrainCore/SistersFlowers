#!/usr/bin/env node
/**
 * Phase 4 — clear leftover Sale/Regular + city price override data.
 *
 * After ONE PRICE (#318), city price columns are unread for sell price, but
 * Product.compareAt* still drives strikethrough badges on cards/PDP.
 * Audit found 0 city undercuts and ~16 compareAt “sale” rows.
 *
 * Mac (/Users/Work/SistersFlowers):
 *   node scripts/cleanup-legacy-pricing.mjs
 *   CLEANUP_LEGACY_PRICING_APPLY=1 node scripts/cleanup-legacy-pricing.mjs
 *
 * Never drops columns (that is a later Prisma migration). Never writes orders.
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPLY = process.env.CLEANUP_LEGACY_PRICING_APPLY === "1";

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
    const compareAtActive = await prisma.$queryRawUnsafe(`
      SELECT
        p.id, p.sku, p.slug, p.published,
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
        OR p."compareAtPrice" IS NOT NULL
        OR p."compareAtSm" IS NOT NULL
        OR p."compareAtMd" IS NOT NULL
        OR p."compareAtLg" IS NOT NULL
        OR p."compareAtGrand" IS NOT NULL
      ORDER BY p.sku
    `);

    const cityPriceRows = await prisma.$queryRawUnsafe(`
      SELECT
        pca.id, p.sku, c.slug AS city,
        pca."priceOverride", pca."priceSm", pca."priceMd", pca."priceLg", pca."priceGrand"
      FROM "ProductCityAvailability" pca
      JOIN "Product" p ON p.id = pca."productId"
      JOIN "City" c ON c.id = pca."cityId"
      WHERE
        pca."priceOverride" IS NOT NULL
        OR pca."priceSm" IS NOT NULL
        OR pca."priceMd" IS NOT NULL
        OR pca."priceLg" IS NOT NULL
        OR pca."priceGrand" IS NOT NULL
      ORDER BY p.sku, c.slug
    `);

    console.log(
      JSON.stringify(
        {
          apply: APPLY,
          compareAtRows: compareAtActive.length,
          cityPriceRows: cityPriceRows.length,
          compareAtActive,
          cityPriceRowsDetail: cityPriceRows,
        },
        null,
        2,
      ),
    );

    if (!APPLY) {
      console.error(
        "\nDry-run only. Set CLEANUP_LEGACY_PRICING_APPLY=1 to null compareAt* and city price fields.",
      );
      return;
    }

    const compareResult = await prisma.product.updateMany({
      data: {
        compareAtPrice: null,
        compareAtSm: null,
        compareAtMd: null,
        compareAtLg: null,
        compareAtGrand: null,
      },
    });

    const cityResult = await prisma.productCityAvailability.updateMany({
      data: {
        priceOverride: null,
        priceSm: null,
        priceMd: null,
        priceLg: null,
        priceGrand: null,
      },
    });

    console.error(
      `\nCleared compareAt on ${compareResult.count} products; nulled city prices on ${cityResult.count} city rows. available flags unchanged.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
