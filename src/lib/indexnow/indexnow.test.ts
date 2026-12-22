import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { submitIndexNowUrls } from "@/lib/indexnow/client";
import {
  journalChangeUrls,
  productChangeUrls,
  workshopChangeUrls,
} from "@/lib/indexnow/events";
import { canAccessPath } from "@/lib/staff-roles";
import {
  chunkUrls,
  journalUrls,
  localeUrls,
  normalizeIndexNowUrls,
  productUrls,
} from "@/lib/indexnow/urls";

describe("IndexNow URLs", () => {
  it("keeps canonical public product URLs and drops duplicates", () => {
    const urls = normalizeIndexNowUrls([
      "https://sistersflowers.vn/en/shop/rose-bouquet?utm_source=x",
      "https://www.sistersflowers.vn/en/shop/rose-bouquet/",
      "https://sistersflowers.vn/vi/shop/rose-bouquet",
    ]);
    assert.deepEqual(urls, [
      "https://sistersflowers.vn/en/shop/rose-bouquet",
      "https://sistersflowers.vn/vi/shop/rose-bouquet",
    ]);
  });

  it("keeps indexable city shop hubs and drops other catalog filters", () => {
    assert.deepEqual(
      normalizeIndexNowUrls([
        "https://sistersflowers.vn/vi/shop?city=dalat",
        "https://sistersflowers.vn/en/shop?type=bouquet",
        "https://sistersflowers.vn/vi/shop?category=birthday",
        "https://sistersflowers.vn/vi/shop?flower=rose",
        "https://sistersflowers.vn/vi/shop?min=500000&max=800000",
      ]),
      [
        "https://sistersflowers.vn/vi/shop?city=dalat",
        "https://sistersflowers.vn/en/shop?type=bouquet",
        "https://sistersflowers.vn/vi/shop?category=birthday",
        "https://sistersflowers.vn/vi/shop?flower=rose",
        "https://sistersflowers.vn/vi/shop",
      ],
    );
  });

  it("rejects foreign domains, admin, checkout, and tokens", () => {
    const urls = normalizeIndexNowUrls([
      "https://example.com/en/shop/rose",
      "https://sistersflowers.vn/admin/products",
      "https://sistersflowers.vn/en/checkout",
      "https://sistersflowers.vn/en/account",
      "https://sistersflowers.vn/en/order/pay/secret-token",
      "not a url",
    ]);
    assert.deepEqual(urls, []);
  });

  it("builds all locale URLs for a product slug change", () => {
    const next = productUrls("new-slug");
    const prev = productUrls("old-slug");
    assert.equal(next.length, 5);
    assert.equal(prev.length, 5);
    assert.ok(next.every((url) => url.includes("/shop/new-slug")));
    assert.ok(localeUrls("/shop").some((url) => url.endsWith("/ru/shop")));
    assert.equal(journalUrls("story").length, 5);
  });

  it("splits batches", () => {
    assert.equal(chunkUrls(["a", "b", "c"], 2).length, 2);
  });

  it("rejects non-indexable public routes and unknown paths", () => {
    const urls = normalizeIndexNowUrls([
      "https://sistersflowers.vn/en/assistant",
      "https://sistersflowers.vn/en/classic",
      "https://sistersflowers.vn/en/hero-preview",
      "https://sistersflowers.vn/en/not-a-page",
      "https://sistersflowers.vn/en/shop/rose/extra",
    ]);
    assert.deepEqual(urls, []);
  });
});

describe("IndexNow content events", () => {
  it("notifies published product create, update, delete, and slug change", () => {
    const created = productChangeUrls({
      kind: "create",
      slug: "rose",
      published: true,
    });
    assert.ok(created.some((url) => url.endsWith("/en/shop/rose")));
    const updated = productChangeUrls({
      kind: "update",
      slug: "rose-new",
      previousSlug: "rose",
      published: true,
      previouslyPublished: true,
    });
    assert.ok(updated.some((url) => url.endsWith("/vi/shop/rose")));
    assert.ok(updated.some((url) => url.endsWith("/vi/shop/rose-new")));
    const removed = productChangeUrls({
      kind: "delete",
      slug: "rose",
      published: true,
      previouslyPublished: true,
    });
    assert.ok(removed.some((url) => url.endsWith("/ko/shop/rose")));
  });

  it("limits price changes to the product and shop listings", () => {
    const urls = productChangeUrls({
      kind: "price",
      slug: "rose",
      published: true,
      previouslyPublished: true,
    });
    assert.ok(urls.every((url) => url.includes("/shop")));
    assert.ok(urls.some((url) => url.endsWith("/en/shop/rose")));
    assert.ok(urls.some((url) => url.endsWith("/vi/shop?city=dalat")));
    assert.equal(
      productChangeUrls({
        kind: "price",
        slug: "hidden",
        published: false,
      }).length,
      0,
    );
  });

  it("skips unpublished drafts and notifies published removals", () => {
    assert.equal(
      productChangeUrls({
        kind: "create",
        slug: "draft",
        published: false,
      }).length,
      0,
    );
    assert.equal(
      journalChangeUrls({
        kind: "save",
        slug: "draft-note",
        published: false,
      }).length,
      0,
    );
    const unpublished = journalChangeUrls({
      kind: "save",
      slug: "story",
      previousSlug: "story",
      published: false,
      previouslyPublished: true,
    });
    assert.ok(unpublished.some((url) => url.endsWith("/en/journal/story")));
    assert.equal(
      workshopChangeUrls({
        kind: "save",
        slug: "draft-class",
        status: "draft",
      }).length,
      0,
    );
    const hidden = workshopChangeUrls({
      kind: "save",
      slug: "class",
      previousSlug: "class",
      status: "hidden",
      previousStatus: "open",
    });
    assert.ok(hidden.some((url) => url.endsWith("/en/workshops/class")));
  });

  it("allows IndexNow admin only for owners", () => {
    assert.equal(canAccessPath("owner", "/admin/seo"), true);
    assert.equal(canAccessPath("manager", "/admin/seo"), false);
    assert.equal(canAccessPath("florist", "/admin/seo"), false);
    assert.equal(canAccessPath("viewer", "/admin/seo"), false);
  });
});

describe("IndexNow client", () => {
  it("does not call the network when the feature flag is off", async () => {
    const previous = process.env.INDEXNOW_ENABLED;
    process.env.INDEXNOW_ENABLED = "0";
    let called = 0;
    const result = await submitIndexNowUrls(
      ["https://sistersflowers.vn/en/shop/rose-bouquet"],
      {
        fetchImpl: async () => {
          called += 1;
          return { status: 200, ok: true };
        },
      },
    );
    assert.equal(result.skipped, "disabled");
    assert.equal(called, 0);
    if (previous === undefined) delete process.env.INDEXNOW_ENABLED;
    else process.env.INDEXNOW_ENABLED = previous;
  });

  it("accepts 200 and 202 without treating them as indexing proof", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    process.env.INDEXNOW_ALLOW_NON_PRODUCTION = "1";
    for (const status of [200, 202]) {
      const result = await submitIndexNowUrls(
        ["https://sistersflowers.vn/vi"],
        {
          fetchImpl: async () => ({ status, ok: true }),
          sleepImpl: async () => undefined,
        },
      );
      assert.equal(result.attempts[0]?.ok, true);
      assert.equal(result.attempts[0]?.status, status);
    }
  });

  it("does not retry 403 or 422", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    process.env.INDEXNOW_ALLOW_NON_PRODUCTION = "1";
    for (const status of [403, 422, 400]) {
      let calls = 0;
      const result = await submitIndexNowUrls(
        ["https://sistersflowers.vn/en/about"],
        {
          fetchImpl: async () => {
            calls += 1;
            return { status, ok: false };
          },
          sleepImpl: async () => undefined,
        },
      );
      assert.equal(calls, 1);
      assert.equal(result.attempts[0]?.ok, false);
      assert.equal(result.attempts[0]?.retryable, false);
    }
  });

  it("retries 429 and 5xx then stops", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    process.env.INDEXNOW_ALLOW_NON_PRODUCTION = "1";
    let calls = 0;
    const result = await submitIndexNowUrls(
      ["https://sistersflowers.vn/en/contact"],
      {
        fetchImpl: async () => {
          calls += 1;
          return { status: calls === 1 ? 429 : 503, ok: false };
        },
        sleepImpl: async () => undefined,
      },
    );
    assert.equal(calls, 5);
    assert.equal(result.submitted, false);
    assert.equal(result.attempts.at(-1)?.retryable, true);
  });

  it("retries network timeouts", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    process.env.INDEXNOW_ALLOW_NON_PRODUCTION = "1";
    let calls = 0;
    const result = await submitIndexNowUrls(
      ["https://sistersflowers.vn/ko/delivery"],
      {
        fetchImpl: async () => {
          calls += 1;
          throw new Error("timeout");
        },
        sleepImpl: async () => undefined,
      },
    );
    assert.equal(calls, 5);
    assert.equal(result.attempts[0]?.error, "timeout");
  });

  it("keeps a successful batch when another batch fails", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    process.env.INDEXNOW_ALLOW_NON_PRODUCTION = "1";
    const urls = Array.from(
      { length: 101 },
      (_, index) => `https://sistersflowers.vn/en/shop/item-${index}`,
    );
    const result = await submitIndexNowUrls(urls, {
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init.body)) as { urlList: string[] };
        return body.urlList.length === 100
          ? { status: 200, ok: true }
          : { status: 403, ok: false };
      },
      sleepImpl: async () => undefined,
    });
    assert.equal(result.batches.length, 2);
    assert.equal(result.batches[0]?.ok, true);
    assert.equal(result.batches[1]?.ok, false);
    assert.equal(result.batches[1]?.retryable, false);
  });

  it("blocks non-production sends unless explicitly allowed", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    delete process.env.INDEXNOW_ALLOW_NON_PRODUCTION;
    const env = process.env as { NODE_ENV?: string };
    const previous = env.NODE_ENV;
    env.NODE_ENV = "development";
    let called = 0;
    const result = await submitIndexNowUrls(
      ["https://sistersflowers.vn/en"],
      {
        fetchImpl: async () => {
          called += 1;
          return { status: 200, ok: true };
        },
      },
    );
    assert.equal(result.skipped, "non_production");
    assert.equal(called, 0);
    env.NODE_ENV = previous;
  });
});
