/**
 * Unpublish near-identical catalog duplicates (keep base / no -2).
 *
 *   node scripts/unpublish-visual-duplicates.mjs
 *   UNPUBLISH_VISUAL_DUPES_APPLY=1 node scripts/unpublish-visual-duplicates.mjs
 *
 * Optional: copy drop price onto keep when drop is higher
 *   UNPUBLISH_VISUAL_DUPES_COPY_HIGHER_PRICE=1 …
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPLY = process.env.UNPUBLISH_VISUAL_DUPES_APPLY === "1";
const COPY_HIGHER =
  process.env.UNPUBLISH_VISUAL_DUPES_COPY_HIGHER_PRICE === "1";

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

  const pairs = JSON.parse(
    await fs.readFile(
      path.join(ROOT, "scripts/data/visual-duplicate-pairs.json"),
      "utf8",
    ),
  );

  const prisma = new PrismaClient();
  const dropSlugs = pairs.map((p) => p.drop);
  const keepSlugs = pairs.map((p) => p.keep);
  const rows = await prisma.product.findMany({
    where: { slug: { in: [...dropSlugs, ...keepSlugs] } },
    select: {
      id: true,
      slug: true,
      price: true,
      published: true,
      nameEn: true,
    },
  });
  const bySlug = new Map(rows.map((r) => [r.slug, r]));

  console.log(`Pairs ${pairs.length} · apply=${APPLY} · copyHigher=${COPY_HIGHER}`);
  for (const pair of pairs) {
    const keep = bySlug.get(pair.keep);
    const drop = bySlug.get(pair.drop);
    console.log(
      `\nKEEP ${pair.keep} price=${keep?.price ?? "?"} published=${keep?.published}`,
    );
    console.log(
      `DROP ${pair.drop} price=${drop?.price ?? "?"} published=${drop?.published}`,
    );
    if (pair.note) console.log(`  note: ${pair.note}`);
  }

  if (!APPLY) {
    console.log("\nDry-run only. Set UNPUBLISH_VISUAL_DUPES_APPLY=1 to unpublish drops.");
    await prisma.$disconnect();
    return;
  }

  let unpublished = 0;
  let pricesCopied = 0;
  for (const pair of pairs) {
    const keep = bySlug.get(pair.keep);
    const drop = bySlug.get(pair.drop);
    if (!drop) {
      console.warn(`Missing drop slug ${pair.drop}`);
      continue;
    }
    if (COPY_HIGHER && keep && drop.price > keep.price) {
      await prisma.product.update({
        where: { id: keep.id },
        data: { price: drop.price },
      });
      pricesCopied += 1;
      console.log(`Copied price ${drop.price} → ${pair.keep}`);
    }
    if (drop.published) {
      await prisma.product.update({
        where: { id: drop.id },
        data: { published: false },
      });
      unpublished += 1;
    }
  }

  console.log(`\nUnpublished ${unpublished}. Prices copied ${pricesCopied}.`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
