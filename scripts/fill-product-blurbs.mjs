#!/usr/bin/env node
/**
 * Fill missing Product blurbs (and optional empty stories) in all five storefront
 * locales: vi / en / ru / ko / zh.
 *
 * Requires DATABASE_URL + OPENAI_API_KEY (secrets/openai.env or env).
 *
 *   FILL_APPLY=1 node scripts/fill-product-blurbs.mjs
 *   FILL_DRY_RUN=1 FILL_LIMIT=5 node scripts/fill-product-blurbs.mjs
 *   FILL_FORCE=1 …                 # overwrite existing blurbs
 *   FILL_PRODUCT_TYPE=bouquet      # optional filter
 *   FILL_STORIES=1                 # also fill empty story* fields
 *
 * Prefer this when homepage/GSC see empty Product.description because blurbEn/Vi
 * were never written after catalog import.
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DRY_RUN = process.env.FILL_DRY_RUN === "1";
const APPLY = process.env.FILL_APPLY === "1";
const FORCE = process.env.FILL_FORCE === "1";
const FILL_STORIES = process.env.FILL_STORIES === "1";
const LIMIT = process.env.FILL_LIMIT
  ? Number(process.env.FILL_LIMIT)
  : null;
const PRODUCT_TYPE = (process.env.FILL_PRODUCT_TYPE || "").trim();
const MODEL = process.env.FILL_MODEL || "gpt-6-luna";
const CONCURRENCY = Number(process.env.FILL_CONCURRENCY || 2);

const BLURB_FIELDS = [
  "blurbEn",
  "blurbVi",
  "blurbRu",
  "blurbKo",
  "blurbZh",
];
const STORY_FIELDS = [
  "storyEn",
  "storyVi",
  "storyRu",
  "storyKo",
  "storyZh",
];

async function loadEnvFile(filePath, { override = false } = {}) {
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
      if (override || !process.env[key]) process.env[key] = val;
    }
  } catch {
    /* optional */
  }
}

function empty(value) {
  return !String(value || "").trim();
}

function needsBlurbs(product) {
  if (FORCE) return true;
  return BLURB_FIELDS.some((f) => empty(product[f]));
}

function needsStories(product) {
  if (!FILL_STORIES) return false;
  if (FORCE) return true;
  return STORY_FIELDS.some((f) => empty(product[f]));
}

async function openaiJson({ apiKey, messages, maxTokens = 1800 }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      reasoning_effort: "none",
      temperature: 0.35,
      response_format: { type: "json_object" },
      messages,
      max_completion_tokens: maxTokens,
    }),
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(body?.error?.message || `OpenAI HTTP ${res.status}`);
  }
  const text = body?.choices?.[0]?.message?.content || "{}";
  return JSON.parse(text);
}

async function generateCopy(apiKey, product) {
  const wantStories = needsStories(product);
  return openaiJson({
    apiKey,
    maxTokens: wantStories ? 2600 : 1600,
    messages: [
      {
        role: "system",
        content:
          "You write Sisters Flowers boutique catalog copy for Da Lat & Da Nang. " +
          "Return JSON only. Locales: Vietnamese (vi), English (en), Russian (ru), " +
          "Korean (ko), Simplified Chinese (zh). Each language must be natural " +
          "(not literal translation). Never invent stem counts, prices, or delivery " +
          "promises. Blurbs: 1–2 short shop sentences. Stories: 2–4 sentences when asked. " +
          "Keep brand names Sisters Flowers, Da Lat, Da Nang.",
      },
      {
        role: "user",
        content: JSON.stringify({
          productType: product.productType || "bouquet",
          nameEn: product.nameEn,
          nameVi: product.nameVi,
          nameRu: product.nameRu,
          nameKo: product.nameKo,
          nameZh: product.nameZh,
          tagEn: product.tagEn,
          tagVi: product.tagVi,
          existingBlurbEn: product.blurbEn,
          existingBlurbVi: product.blurbVi,
          existingStoryEn: product.storyEn,
          existingStoryVi: product.storyVi,
          fillStories: wantStories,
          required: {
            blurbVi: "1–2 sentences VI",
            blurbEn: "1–2 sentences EN",
            blurbRu: "1–2 sentences RU",
            blurbKo: "1–2 sentences KO",
            blurbZh: "1–2 sentences ZH",
            ...(wantStories
              ? {
                  storyVi: "2–4 sentences VI",
                  storyEn: "2–4 sentences EN",
                  storyRu: "2–4 sentences RU",
                  storyKo: "2–4 sentences KO",
                  storyZh: "2–4 sentences ZH",
                }
              : {}),
          },
        }),
      },
    ],
  });
}

async function mapPool(items, concurrency, worker) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (queue.length) {
        const item = queue.shift();
        if (!item) break;
        await worker(item);
      }
    }),
  );
}

async function main() {
  // Prefer secrets/supabase.env for DB (same password enrich used), even if
  // `.env` / `.env.local` still hold a stale DATABASE_URL.
  await loadEnvFile(path.join(ROOT, ".env.local"));
  await loadEnvFile(path.join(ROOT, ".env"));
  await loadEnvFile(path.join(ROOT, "secrets", "supabase.env"), {
    override: true,
  });
  await loadEnvFile(path.join(ROOT, "secrets", "openai.env"));

  if (!APPLY && !DRY_RUN) {
    console.error("Set FILL_APPLY=1 or FILL_DRY_RUN=1");
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error("Missing DATABASE_URL");
    process.exit(1);
  }
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey || apiKey === "REPLACE_WITH_REAL_KEY" || apiKey === "sk-...") {
    console.error(
      "Missing OPENAI_API_KEY. Put it in secrets/openai.env (not .example).",
    );
    process.exit(2);
  }

  const prisma = new PrismaClient();
  const typeWhere = PRODUCT_TYPE ? { productType: PRODUCT_TYPE } : {};
  let products = await prisma.product.findMany({
    where: { published: true, ...typeWhere },
    orderBy: { sortOrder: "asc" },
  });
  products = products.filter(
    (p) => needsBlurbs(p) || needsStories(p),
  );
  if (LIMIT) products = products.slice(0, LIMIT);

  console.log(
    `Fill blurbs for ${products.length} products (apply=${APPLY} dry=${DRY_RUN} force=${FORCE} stories=${FILL_STORIES} type=${PRODUCT_TYPE || "all"})`,
  );

  let done = 0;
  let failed = 0;
  let skipped = 0;

  await mapPool(products, CONCURRENCY, async (product) => {
    const label = product.nameEn || product.slug;
    try {
      if (!needsBlurbs(product) && !needsStories(product)) {
        skipped++;
        console.log(`${label}: skip`);
        return;
      }
      const copy = await generateCopy(apiKey, product);
      const data = {};

      for (const field of BLURB_FIELDS) {
        if (!FORCE && !empty(product[field])) continue;
        const value = String(copy[field] || "").trim();
        if (!value) throw new Error(`AI missing ${field}`);
        data[field] = value;
      }

      if (FILL_STORIES) {
        for (const field of STORY_FIELDS) {
          if (!FORCE && !empty(product[field])) continue;
          const value = String(copy[field] || "").trim();
          if (!value) throw new Error(`AI missing ${field}`);
          data[field] = value;
        }
      }

      if (!Object.keys(data).length) {
        skipped++;
        console.log(`${label}: nothing to write`);
        return;
      }

      if (APPLY && !DRY_RUN) {
        await prisma.product.update({ where: { id: product.id }, data });
      }
      done++;
      console.log(
        `${label}: ok wrote ${Object.keys(data).join(",")}${DRY_RUN ? " (dry)" : ""}`,
      );
    } catch (err) {
      failed++;
      console.error(`${label}: FAIL`, err?.message || err);
    }
  });

  await prisma.$disconnect();
  console.log(`Done. done=${done} failed=${failed} skipped=${skipped}`);
  if (failed) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
