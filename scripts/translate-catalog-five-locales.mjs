#!/usr/bin/env node
/**
 * Backfill Product + JournalPost Ru/Ko/Zh copy from English (OpenAI).
 *
 * Requires DATABASE_URL (+ OPENAI_API_KEY).
 *
 *   TRANSLATE_APPLY=1 node scripts/translate-catalog-five-locales.mjs
 *   TRANSLATE_DRY_RUN=1 TRANSLATE_LIMIT=3 node scripts/translate-catalog-five-locales.mjs
 *   TRANSLATE_FORCE=1 …   # overwrite non-empty Ru/Ko/Zh
 *   TRANSLATE_ONLY=products|journal|all
 */
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { PrismaClient } from "@prisma/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DRY_RUN = process.env.TRANSLATE_DRY_RUN === "1";
const APPLY = process.env.TRANSLATE_APPLY === "1";
const FORCE = process.env.TRANSLATE_FORCE === "1";
const LIMIT = process.env.TRANSLATE_LIMIT
  ? Number(process.env.TRANSLATE_LIMIT)
  : null;
const ONLY = (process.env.TRANSLATE_ONLY || "all").trim();
const MODEL = process.env.TRANSLATE_MODEL || "gpt-6-luna";
const CONCURRENCY = Number(process.env.TRANSLATE_CONCURRENCY || 2);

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

async function openaiJson({ apiKey, messages, maxTokens = 2500 }) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      reasoning_effort: "none",
      temperature: 0.2,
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

function needsLocaleFields(row, fields, locales = ["Ru", "Ko", "Zh"]) {
  if (FORCE) return true;
  return locales.some((loc) =>
    fields.some((base) => !String(row[`${base}${loc}`] || "").trim()),
  );
}

async function mapPool(items, concurrency, worker) {
  const queue = [...items];
  const runners = Array.from({ length: concurrency }, async () => {
    while (queue.length) {
      const item = queue.shift();
      if (!item) break;
      await worker(item);
    }
  });
  await Promise.all(runners);
}

async function translateProduct(apiKey, product) {
  const source = {
    nameEn: product.nameEn,
    nameVi: product.nameVi,
    tagEn: product.tagEn,
    tagVi: product.tagVi,
    blurbEn: product.blurbEn,
    blurbVi: product.blurbVi,
    storyEn: product.storyEn,
    storyVi: product.storyVi,
    seoTitleEn: product.seoTitleEn,
    seoTitleVi: product.seoTitleVi,
    seoDescriptionEn: product.seoDescriptionEn,
    seoDescriptionVi: product.seoDescriptionVi,
    imageAltEn: product.imageAltEn,
    imageAltVi: product.imageAltVi,
  };
  return openaiJson({
    apiKey,
    maxTokens: 2200,
    messages: [
      {
        role: "system",
        content:
          "You translate Sisters Flowers boutique product copy into Russian (ru), Korean (ko), and Simplified Chinese (zh). Keep brand names (Sisters Flowers, Da Lat, Da Nang, VietQR, Zalo). Return JSON only with keys: nameRu,nameKo,nameZh,tagRu,tagKo,tagZh,blurbRu,blurbKo,blurbZh,storyRu,storyKo,storyZh,seoTitleRu,seoTitleKo,seoTitleZh,seoDescriptionRu,seoDescriptionKo,seoDescriptionZh,imageAltRu,imageAltKo,imageAltZh. Empty source fields may stay empty strings. Premium florist tone; no marketing fluff inventions.",
      },
      {
        role: "user",
        content: JSON.stringify(source),
      },
    ],
  });
}

async function translateJournal(apiKey, post) {
  const source = {
    titleEn: post.titleEn,
    titleVi: post.titleVi,
    excerptEn: post.excerptEn,
    excerptVi: post.excerptVi,
    bodyEn: post.bodyEn,
    bodyVi: post.bodyVi,
    coverAltEn: post.coverAltEn,
    coverAltVi: post.coverAltVi,
    seoTitleEn: post.seoTitleEn,
    seoTitleVi: post.seoTitleVi,
    seoDescriptionEn: post.seoDescriptionEn,
    seoDescriptionVi: post.seoDescriptionVi,
  };
  return openaiJson({
    apiKey,
    maxTokens: 6000,
    messages: [
      {
        role: "system",
        content:
          "Translate Sisters Flowers Journal HTML articles into Russian (ru), Korean (ko), and Simplified Chinese (zh). Preserve all HTML tags/attributes and internal links. Keep proper nouns. Return JSON with: titleRu,titleKo,titleZh,excerptRu,excerptKo,excerptZh,bodyRu,bodyKo,bodyZh,coverAltRu,coverAltKo,coverAltZh,seoTitleRu,seoTitleKo,seoTitleZh,seoDescriptionRu,seoDescriptionKo,seoDescriptionZh.",
      },
      {
        role: "user",
        content: JSON.stringify(source),
      },
    ],
  });
}

async function main() {
  await loadEnvFile(path.join(ROOT, ".env.local"));
  await loadEnvFile(path.join(ROOT, ".env"));
  await loadEnvFile(path.join(ROOT, "secrets", "openai.env"));
  await loadEnvFile(path.join(ROOT, "secrets", "supabase.env"));

  if (!process.env.DATABASE_URL) {
    console.error("Missing DATABASE_URL");
    process.exit(1);
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error("Missing OPENAI_API_KEY");
    process.exit(1);
  }
  if (!APPLY && !DRY_RUN) {
    console.error("Set TRANSLATE_APPLY=1 or TRANSLATE_DRY_RUN=1");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  let productDone = 0;
  let journalDone = 0;

  try {
    if (ONLY === "all" || ONLY === "products") {
      const products = await prisma.product.findMany({
        orderBy: { sortOrder: "asc" },
      });
      const todo = products
        .filter((p) => !p.contentLocked)
        .filter((p) =>
          needsLocaleFields(p, [
            "name",
            "tag",
            "blurb",
            "story",
            "seoTitle",
            "seoDescription",
            "imageAlt",
          ]),
        )
        .slice(0, LIMIT || undefined);
      console.log(`Products to translate: ${todo.length}/${products.length}`);
      await mapPool(todo, CONCURRENCY, async (product) => {
        process.stdout.write(`· product ${product.sku || product.slug}\n`);
        const out = await translateProduct(apiKey, product);
        if (DRY_RUN) {
          console.log(
            JSON.stringify(
              { slug: product.slug, nameRu: out.nameRu, nameKo: out.nameKo, nameZh: out.nameZh },
              null,
              2,
            ),
          );
          return;
        }
        await prisma.product.update({
          where: { id: product.id },
          data: {
            nameRu: FORCE ? out.nameRu || product.nameRu || "" : product.nameRu || out.nameRu || "",
            nameKo: FORCE ? out.nameKo || product.nameKo || "" : product.nameKo || out.nameKo || "",
            nameZh: FORCE ? out.nameZh || product.nameZh || "" : product.nameZh || out.nameZh || "",
            tagRu: FORCE ? out.tagRu || product.tagRu || "" : product.tagRu || out.tagRu || "",
            tagKo: FORCE ? out.tagKo || product.tagKo || "" : product.tagKo || out.tagKo || "",
            tagZh: FORCE ? out.tagZh || product.tagZh || "" : product.tagZh || out.tagZh || "",
            blurbRu: FORCE ? out.blurbRu || product.blurbRu || "" : product.blurbRu || out.blurbRu || "",
            blurbKo: FORCE ? out.blurbKo || product.blurbKo || "" : product.blurbKo || out.blurbKo || "",
            blurbZh: FORCE ? out.blurbZh || product.blurbZh || "" : product.blurbZh || out.blurbZh || "",
            storyRu: FORCE ? out.storyRu || product.storyRu || "" : product.storyRu || out.storyRu || "",
            storyKo: FORCE ? out.storyKo || product.storyKo || "" : product.storyKo || out.storyKo || "",
            storyZh: FORCE ? out.storyZh || product.storyZh || "" : product.storyZh || out.storyZh || "",
            seoTitleRu: FORCE ? out.seoTitleRu || product.seoTitleRu || "" : product.seoTitleRu || out.seoTitleRu || "",
            seoTitleKo: FORCE ? out.seoTitleKo || product.seoTitleKo || "" : product.seoTitleKo || out.seoTitleKo || "",
            seoTitleZh: FORCE ? out.seoTitleZh || product.seoTitleZh || "" : product.seoTitleZh || out.seoTitleZh || "",
            seoDescriptionRu: FORCE ? out.seoDescriptionRu || product.seoDescriptionRu || "" : product.seoDescriptionRu || out.seoDescriptionRu || "",
            seoDescriptionKo: FORCE ? out.seoDescriptionKo || product.seoDescriptionKo || "" : product.seoDescriptionKo || out.seoDescriptionKo || "",
            seoDescriptionZh: FORCE ? out.seoDescriptionZh || product.seoDescriptionZh || "" : product.seoDescriptionZh || out.seoDescriptionZh || "",
            imageAltRu: FORCE ? out.imageAltRu || product.imageAltRu || "" : product.imageAltRu || out.imageAltRu || "",
            imageAltKo: FORCE ? out.imageAltKo || product.imageAltKo || "" : product.imageAltKo || out.imageAltKo || "",
            imageAltZh: FORCE ? out.imageAltZh || product.imageAltZh || "" : product.imageAltZh || out.imageAltZh || "",
          },
        });
        productDone += 1;
      });
    }

    if (ONLY === "all" || ONLY === "journal") {
      const posts = await prisma.journalPost.findMany({
        orderBy: { publishedAt: "desc" },
      });
      const todo = posts
        .filter((p) =>
          needsLocaleFields(p, [
            "title",
            "excerpt",
            "body",
            "coverAlt",
            "seoTitle",
            "seoDescription",
          ]),
        )
        .slice(0, LIMIT || undefined);
      console.log(`Journal posts to translate: ${todo.length}/${posts.length}`);
      await mapPool(todo, Math.min(CONCURRENCY, 2), async (post) => {
        process.stdout.write(`· journal ${post.slug}\n`);
        const out = await translateJournal(apiKey, post);
        if (DRY_RUN) {
          console.log(
            JSON.stringify(
              { slug: post.slug, titleRu: out.titleRu, titleKo: out.titleKo, titleZh: out.titleZh },
              null,
              2,
            ),
          );
          return;
        }
        await prisma.journalPost.update({
          where: { id: post.id },
          data: {
            titleRu: out.titleRu || "",
            titleKo: out.titleKo || "",
            titleZh: out.titleZh || "",
            excerptRu: out.excerptRu || "",
            excerptKo: out.excerptKo || "",
            excerptZh: out.excerptZh || "",
            bodyRu: out.bodyRu || "",
            bodyKo: out.bodyKo || "",
            bodyZh: out.bodyZh || "",
            coverAltRu: out.coverAltRu || "",
            coverAltKo: out.coverAltKo || "",
            coverAltZh: out.coverAltZh || "",
            seoTitleRu: out.seoTitleRu || "",
            seoTitleKo: out.seoTitleKo || "",
            seoTitleZh: out.seoTitleZh || "",
            seoDescriptionRu: out.seoDescriptionRu || "",
            seoDescriptionKo: out.seoDescriptionKo || "",
            seoDescriptionZh: out.seoDescriptionZh || "",
          },
        });
        journalDone += 1;
      });
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(
    DRY_RUN
      ? "Dry run complete (no writes)."
      : `Applied product=${productDone} journal=${journalDone}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
