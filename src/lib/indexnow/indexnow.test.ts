import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { submitIndexNowUrls } from "@/lib/indexnow/client";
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
});

describe("IndexNow client", () => {
  it("does not call the network when the feature flag is off", async () => {
    const previous = process.env.INDEXNOW_ENABLED;
    delete process.env.INDEXNOW_ENABLED;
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

  it("blocks non-production sends unless explicitly allowed", async () => {
    process.env.INDEXNOW_ENABLED = "1";
    delete process.env.INDEXNOW_ALLOW_NON_PRODUCTION;
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "development";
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
    process.env.NODE_ENV = previous;
  });
});
