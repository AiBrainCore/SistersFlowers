import "../google-merchant/test-async-storage";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it } from "node:test";
import sharp from "sharp";

const testUrl = process.env.INDEXNOW_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("catalog AI queue", { skip: !testUrl }, () => {
  let db: typeof import("@/lib/db").prisma;
  let queue: typeof import("./queue");
  let lifecycle: typeof import("./lifecycle");
  let copy: typeof import("./copy");
  let budget: typeof import("./budget");
  const prefix = `cai-${randomUUID().slice(0, 8)}`;
  const ids: string[] = [];
  const createdAttrs: string[] = [];
  const createdCats: string[] = [];
  const realFetch = globalThis.fetch;
  const cacheGlobal = globalThis as { __incrementalCache?: unknown };
  let previousCache: unknown;
  let photo: Buffer;
  let calls: Array<{ name: string; keys: string[] }> = [];
  let fetched: string[] = [];
  let mode: "ok" | "fail" | "auth" | "invalid" | "slow" = "ok";
  let generation = 0;

  const sample = (key: string) => {
    const locale = key.slice(-2);
    const text = { En: "Fresh rose bouquet", Vi: "Bó hoa hồng tươi", Ru: "Свежий букет роз", Ko: "신선한 장미 꽃다발", Zh: "新鲜玫瑰花束" }[locale]!;
    return `${text} ${generation}`;
  };

  before(async () => {
    process.env.OPENAI_API_KEY = "test-key";
    db = (await import("@/lib/db")).prisma;
    queue = await import("./queue");
    lifecycle = await import("./lifecycle");
    copy = await import("./copy");
    budget = await import("./budget");
    const { CATALOG_TAXONOMY } = await import("./taxonomy");
    const { OCCASION_SLUGS } = await import("./schema");
    for (const row of CATALOG_TAXONOMY) {
      if (!(await db.catalogAttribute.findUnique({ where: { slug: row.slug } }))) {
        createdAttrs.push((await db.catalogAttribute.create({ data: row })).id);
      }
    }
    for (const slug of OCCASION_SLUGS) {
      if (!(await db.category.findUnique({ where: { slug } }))) {
        createdCats.push((await db.category.create({ data: { slug, nameEn: slug, nameVi: slug } })).id);
      }
    }
    photo = await sharp({ create: { width: 20, height: 30, channels: 3, background: "#e88" } }).jpeg().toBuffer();
    previousCache = cacheGlobal.__incrementalCache;
    cacheGlobal.__incrementalCache = { generateSimpleCacheKey: async (key: string) => key, get: async () => null, set: async () => undefined };
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (!url.includes("api.openai.com")) {
        fetched.push(url);
        if (url.includes("missing")) return new Response("no", { status: 404 });
        return new Response(new Uint8Array(Buffer.concat([photo, Buffer.from(url)])));
      }
      const body = JSON.parse(String(init?.body));
      assert.equal(body.response_format.type, "json_schema");
      assert.equal(body.response_format.json_schema.strict, true);
      const { name, schema } = body.response_format.json_schema;
      calls.push({ name, keys: schema.required });
      if (mode === "slow") await new Promise((resolve) => setTimeout(resolve, 150));
      if (mode === "fail") return Response.json({ error: { message: "server down" } }, { status: 500 });
      if (mode === "auth") return Response.json({ error: { code: "invalid_api_key", message: "bad key" } }, { status: 401 });
      const content =
        name === "catalog_analysis"
          ? {
              mainFlowers: ["rose"],
              secondaryFlowers: [],
              colors: mode === "invalid" ? ["Magenta"] : ["pink", "white"],
              styles: ["romantic"],
              occasions: ["birthday"],
              arrangementType: "bouquet",
              wrapping: "pink paper",
              dominantColor: "pink",
              confidence: 0.9,
              warnings: [],
            }
          : Object.fromEntries((schema.required as string[]).map((key) => [key, sample(key)]));
      return Response.json({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }],
        usage: { prompt_tokens: 1000, completion_tokens: 500 },
      });
    }) as typeof fetch;
  });

  beforeEach(async () => {
    calls = [];
    fetched = [];
    mode = "ok";
    generation = 0;
    delete process.env.CATALOG_AI_DAILY_REQUEST_LIMIT;
    await db.catalogAiState.deleteMany();
    await db.catalogAiUsage.deleteMany();
    await db.catalogAiControl.deleteMany();
  });

  after(async () => {
    globalThis.fetch = realFetch;
    cacheGlobal.__incrementalCache = previousCache;
    delete process.env.OPENAI_API_KEY;
    delete process.env.CATALOG_AI_DAILY_REQUEST_LIMIT;
    if (!db) return;
    await db.product.deleteMany({ where: { id: { in: ids } } });
    await db.catalogAttribute.deleteMany({ where: { id: { in: createdAttrs } } });
    await db.category.deleteMany({ where: { id: { in: createdCats } } });
    await db.catalogAiUsage.deleteMany();
    await db.catalogAiControl.deleteMany();
    await db.$disconnect();
  });

  async function create(extra: Record<string, unknown> = {}, enroll = true) {
    const n = ids.length;
    const product = await db.product.create({
      data: {
        slug: `${prefix}-${n}`,
        sku: `${prefix}-${n}`.toUpperCase(),
        price: 450000,
        priceSm: 450000,
        image: `https://img.test/${n}/main.webp`,
        imageFallback: `https://img.test/${n}/main.jpg`,
        nameEn: "Pink rose bouquet",
        nameVi: "Bó hoa hồng phấn",
        tagEn: "",
        tagVi: "",
        blurbEn: "",
        blurbVi: "",
        storyEn: "",
        storyVi: "",
        contentSource: "manual",
        ...extra,
      },
    });
    ids.push(product.id);
    if (enroll) await db.$transaction((tx) => lifecycle.enrollCatalogAi(tx, product.id, false));
    return product;
  }

  const load = (id: string) =>
    db.product.findUniqueOrThrow({
      where: { id },
      include: {
        catalogAi: true,
        analysis: true,
        attributes: { include: { attribute: true } },
        categories: { include: { category: true } },
      },
    });

  async function staffSave(id: string, edit: (values: Record<string, string>) => void, extra: Record<string, unknown> = {}) {
    const product = await load(id);
    const values = copy.readCopy(product);
    const snapshot = {
      copy: { ...values },
      attributes: product.attributes.map((row) => row.attributeId),
      categories: product.categories.map((row) => row.categoryId),
    };
    edit(values);
    return lifecycle.saveEnrolledProduct({
      productId: id,
      data: extra,
      copy: values,
      attributeIds: snapshot.attributes,
      categoryIds: snapshot.categories,
      snapshot,
      contentLocked: false,
    });
  }

  it("prepares a new product in five languages, filters, and the Merchant feed", async () => {
    const legacy = await create({ aiStatus: "pending" }, false);
    const product = await create();
    const result = await queue.processCatalogQueue();
    assert.equal(result.processed, 1);
    assert.deepEqual(calls.map((call) => call.name), ["catalog_analysis", "catalog_copy", "catalog_translation"]);
    assert.deepEqual(fetched, [product.imageFallback]);

    const done = await load(product.id);
    assert.equal(done.aiStatus, "applied");
    assert.equal(done.catalogAi?.status, "done");
    assert.equal(done.nameEn, "Pink rose bouquet");
    assert.equal(done.nameVi, "Bó hoa hồng phấn");
    for (const key of copy.COPY_KEYS) assert.ok(done[key], key);
    assert.deepEqual(done.attributes.map((row) => row.attribute.slug).sort(), ["bouquet", "pink", "romantic", "rose", "white"]);
    assert.ok(done.attributes.every((row) => row.confidence < 1));
    assert.deepEqual(done.categories.map((row) => row.category.slug), ["birthday"]);
    assert.equal(done.price, 450000);
    assert.equal(done.sku, product.sku);

    const untouched = await load(legacy.id);
    assert.equal(untouched.aiStatus, "pending");
    assert.equal(untouched.analysis, null);

    const { buildGoogleMerchantFeed } = await import("@/lib/google-merchant/feed");
    for (const locale of ["vi", "en", "ru", "ko", "zh"] as const) {
      const feed = await buildGoogleMerchantFeed({ locale, citySlug: "danang" });
      const item = feed.items.find((row) => row.itemGroupId === product.sku || row.id.startsWith(product.sku));
      assert.ok(item, locale);
      assert.ok(item.color, locale);
      assert.ok(item.productDetails?.length, locale);
      assert.deepEqual(feed.issues.filter((issue) => issue.sku === product.sku), []);
    }
    const usage = await budget.usageToday();
    assert.equal(usage.requests, 3);
    assert.equal(usage.costMicros, 3 * 350);
  });

  it("keeps staff choices and refreshes only changed translations", async () => {
    const red = await db.catalogAttribute.findUniqueOrThrow({ where: { slug: "red" } });
    const romance = await db.category.findUniqueOrThrow({ where: { slug: "romance" } });
    const product = await create({
      blurbEn: "Staff blurb",
      attributes: { create: [{ attributeId: red.id, confidence: 1 }] },
      categories: { create: [{ categoryId: romance.id }] },
    });
    await queue.processCatalogQueue();
    let done = await load(product.id);
    assert.equal(done.blurbEn, "Staff blurb");
    assert.deepEqual(done.attributes.filter((row) => row.attribute.kind === "color").map((row) => row.attribute.slug), ["red"]);
    assert.deepEqual(done.categories.map((row) => row.category.slug), ["romance"]);

    assert.equal((await staffSave(product.id, () => {})).queued, false);
    done = await load(product.id);
    assert.ok(done.attributes.find((row) => row.attribute.slug === "rose")!.confidence < 1);

    calls = [];
    generation = 1;
    const saved = await staffSave(product.id, (values) => {
      values.blurbEn = "Updated staff blurb";
      values.blurbRu = "Ручной перевод";
    });
    assert.equal(saved.queued, true);
    await queue.processCatalogQueue();
    assert.deepEqual(calls.map((call) => call.name), ["catalog_copy", "catalog_translation"]);
    assert.deepEqual(calls[0].keys, ["blurbVi"]);
    assert.deepEqual(calls[1].keys.sort(), ["blurbKo", "blurbZh"]);
    done = await load(product.id);
    assert.equal(done.blurbRu, "Ручной перевод");
    assert.ok(done.blurbKo.endsWith("1"));
  });

  it("analyzes the replacement photo", async () => {
    const product = await create();
    await queue.processCatalogQueue();
    fetched = [];
    calls = [];
    await staffSave(product.id, () => {}, { image: "https://img.test/new/main.webp", imageFallback: "https://img.test/new/main.jpg" });
    await queue.processCatalogQueue();
    assert.deepEqual(fetched, ["https://img.test/new/main.jpg"]);
    assert.equal(calls[0].name, "catalog_analysis");
  });

  it("only refreshes analysis for a replaced photo on an older product", async () => {
    const legacy = await create({}, false);
    await db.$transaction((tx) => lifecycle.enrollImageRefresh(tx, legacy.id));
    await queue.processCatalogQueue();
    const done = await load(legacy.id);
    assert.ok(done.analysis);
    assert.equal(done.nameRu, "");
    assert.equal(done.attributes.length, 0);
    assert.deepEqual(calls.map((call) => call.name), ["catalog_analysis"]);
  });

  it("retries failures, stops after three, and can be retried by staff", async () => {
    const product = await create();
    mode = "fail";
    for (let attempt = 1; attempt <= 3; attempt++) {
      const result = await queue.processCatalogQueue();
      assert.equal(result.failed, 1);
      const row = await load(product.id);
      assert.equal(row.catalogAi?.attempts, attempt);
      assert.equal(row.catalogAi?.errorCode, "api");
      assert.equal((await queue.processCatalogQueue()).queued, 0);
      await db.catalogAiState.update({ where: { productId: product.id }, data: { nextAttemptAt: new Date(0) } });
    }
    assert.equal((await load(product.id)).catalogAi?.status, "failed");
    assert.equal((await queue.processCatalogQueue()).queued, 0);
    mode = "ok";
    assert.equal(await lifecycle.retryCatalogAi(product.id), true);
    assert.equal((await queue.processCatalogQueue()).processed, 1);
  });

  it("records validation and photo errors", async () => {
    const invalid = await create();
    mode = "invalid";
    await queue.processCatalogQueue();
    assert.equal((await load(invalid.id)).catalogAi?.errorCode, "validation");
    assert.equal((await load(invalid.id)).analysis, null);
    mode = "ok";
    const missing = await create({ image: "https://img.test/missing.webp", imageFallback: "" });
    await queue.processCatalogQueue(1, { productId: missing.id });
    assert.equal((await load(missing.id)).catalogAi?.errorCode, "image");
  });

  it("recovers interrupted work and never processes one product twice", async () => {
    const product = await create();
    await db.catalogAiState.update({
      where: { productId: product.id },
      data: { status: "processing", attempts: 1, leaseToken: "old", leaseUntil: new Date(0) },
    });
    mode = "slow";
    const results = await Promise.all([queue.processCatalogQueue(), queue.processCatalogQueue()]);
    assert.equal(results.reduce((sum, row) => sum + row.processed, 0), 1);
    assert.equal(calls.filter((call) => call.name === "catalog_analysis").length, 1);
    assert.equal((await load(product.id)).catalogAi?.status, "done");
  });

  it("discards a run that a staff save superseded", async () => {
    const product = await create();
    mode = "slow";
    const running = queue.processCatalogQueue();
    while (!calls.length) await new Promise((resolve) => setTimeout(resolve, 10));
    await staffSave(product.id, (values) => { values.nameEn = "Staff rename"; });
    await running;
    const row = await load(product.id);
    assert.equal(row.nameEn, "Staff rename");
    assert.equal(row.catalogAi?.status, "pending");
    assert.equal(row.analysis, null);
  });

  it("pauses on authentication errors without using attempts", async () => {
    const product = await create();
    mode = "auth";
    const result = await queue.processCatalogQueue();
    assert.equal(result.error, "auth");
    const row = await load(product.id);
    assert.equal(row.catalogAi?.status, "pending");
    assert.equal(row.catalogAi?.attempts, 0);
    mode = "ok";
    assert.equal((await queue.processCatalogQueue()).error, "auth");
    assert.equal(calls.length, 1);
    await budget.resumeQueue();
    assert.equal((await queue.processCatalogQueue()).processed, 1);
  });

  it("stops at the daily limit", async () => {
    const product = await create();
    process.env.CATALOG_AI_DAILY_REQUEST_LIMIT = "2";
    const result = await queue.processCatalogQueue();
    assert.equal(result.error, "daily_limit");
    assert.equal(calls.length, 2);
    assert.equal((await load(product.id)).catalogAi?.attempts, 0);
    assert.equal((await queue.processCatalogQueue()).error, "daily_limit");
    delete process.env.CATALOG_AI_DAILY_REQUEST_LIMIT;
    calls = [];
    assert.equal((await queue.processCatalogQueue()).processed, 1);
    assert.deepEqual(calls.map((call) => call.name), ["catalog_translation"]);
  });

  it("skips locked products", async () => {
    await create({ contentLocked: true });
    assert.equal((await queue.processCatalogQueue()).queued, 0);
    assert.equal(calls.length, 0);
  });
});
