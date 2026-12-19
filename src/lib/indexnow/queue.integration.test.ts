import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";

const testUrl = process.env.INDEXNOW_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("IndexNow queue integration", { skip: !testUrl }, () => {
  before(async () => {
    process.env.DATABASE_URL = testUrl;
    process.env.DIRECT_URL = testUrl;
    process.env.INDEXNOW_ENABLED = "1";
    process.env.INDEXNOW_ALLOW_NON_PRODUCTION = "1";
  });

  after(async () => {
    const { prisma } = await import("@/lib/db");
    await prisma.indexNowSubmission.deleteMany();
    await prisma.$disconnect();
  });

  it("enqueues without processing and coalesces identical pending work", async () => {
    const { prisma } = await import("@/lib/db");
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    await prisma.indexNowSubmission.deleteMany();
    const urls = ["https://sistersflowers.vn/en/shop/rose-bouquet"];
    await scheduleIndexNow(urls, "product.create");
    await scheduleIndexNow(urls, "product.create");
    const rows = await prisma.indexNowSubmission.findMany();
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.status, "pending");
  });

  it("keeps history and records a later identical change", async () => {
    const { prisma } = await import("@/lib/db");
    const { processIndexNowQueue, scheduleIndexNow } = await import(
      "@/lib/indexnow/queue"
    );
    await prisma.indexNowSubmission.deleteMany();
    const urls = ["https://sistersflowers.vn/vi/shop/rose-bouquet"];
    await scheduleIndexNow(urls, "product.update");
    await processIndexNowQueue(5, {
      submit: async (batch) => ({
        submitted: true,
        attempts: [],
        batches: [
          {
            urls: batch,
            ok: true,
            retryable: false,
            status: 200,
          },
        ],
      }),
    });
    await scheduleIndexNow(urls, "product.update");
    const rows = await prisma.indexNowSubmission.findMany({
      orderBy: { createdAt: "asc" },
    });
    assert.equal(rows.length, 2);
    assert.equal(rows[0]?.status, "success");
    assert.equal(rows[1]?.status, "pending");
  });

  it("claims a row once when cron and admin drain run together", async () => {
    const { prisma } = await import("@/lib/db");
    const { processIndexNowQueue, scheduleIndexNow } = await import(
      "@/lib/indexnow/queue"
    );
    await prisma.indexNowSubmission.deleteMany();
    await scheduleIndexNow(
      ["https://sistersflowers.vn/en/journal"],
      "journal.publish",
    );
    let calls = 0;
    const submit = async (batch: string[]) => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 80));
      return {
        submitted: true,
        attempts: [],
        batches: [{ urls: batch, ok: true, retryable: false, status: 200 }],
      };
    };
    await Promise.all([
      processIndexNowQueue(5, { submit }),
      processIndexNowQueue(5, { submit }),
    ]);
    assert.equal(calls, 1);
    const row = await prisma.indexNowSubmission.findFirst();
    assert.equal(row?.status, "success");
  });

  it("retries only failed retryable batches", async () => {
    const { prisma } = await import("@/lib/db");
    const { processIndexNowQueue, scheduleIndexNow } = await import(
      "@/lib/indexnow/queue"
    );
    await prisma.indexNowSubmission.deleteMany();
    await scheduleIndexNow(
      ["https://sistersflowers.vn/en/contact"],
      "manual",
    );
    await processIndexNowQueue(5, {
      submit: async (batch) => ({
        submitted: false,
        attempts: [],
        batches: [
          {
            urls: batch,
            ok: false,
            retryable: true,
            status: 429,
            error: "http_429",
          },
        ],
      }),
    });
    const row = await prisma.indexNowSubmission.findFirst();
    assert.equal(row?.status, "retry");
    assert.match(row?.urlsJson || "", /contact/);
  });

  it("marks mixed batch outcomes as partial without resending successes", async () => {
    const { prisma } = await import("@/lib/db");
    const { processIndexNowQueue, scheduleIndexNow } = await import(
      "@/lib/indexnow/queue"
    );
    await prisma.indexNowSubmission.deleteMany();
    await scheduleIndexNow(
      ["https://sistersflowers.vn/en/about", "https://sistersflowers.vn/vi/about"],
      "manual",
    );
    await processIndexNowQueue(5, {
      submit: async () => ({
        submitted: true,
        attempts: [],
        batches: [
          {
            urls: ["https://sistersflowers.vn/en/about"],
            ok: true,
            retryable: false,
            status: 200,
          },
          {
            urls: ["https://sistersflowers.vn/vi/about"],
            ok: false,
            retryable: false,
            status: 403,
            error: "http_403",
          },
        ],
      }),
    });
    const row = await prisma.indexNowSubmission.findFirst();
    assert.equal(row?.status, "partial");
    assert.match(row?.urlsJson || "", /vi\/about/);
    assert.equal((row?.urlsJson || "").includes("en/about"), false);
  });

  it("does not throw when enqueue input is rejected", async () => {
    const { scheduleIndexNow } = await import("@/lib/indexnow/queue");
    await scheduleIndexNow(
      ["https://example.com/en/shop/rose", "https://sistersflowers.vn/en/checkout"],
      "product.create",
    );
  });

  it("recovers a processing row after the lease expires", async () => {
    const { prisma } = await import("@/lib/db");
    const { processIndexNowQueue } = await import("@/lib/indexnow/queue");
    await prisma.indexNowSubmission.deleteMany();
    await prisma.indexNowSubmission.create({
      data: {
        dedupeKey: "lease-recovery",
        reason: "product.update",
        urlsJson: JSON.stringify(["https://sistersflowers.vn/en/delivery"]),
        status: "processing",
        claimToken: "stale",
        claimedAt: new Date(Date.now() - 10 * 60_000),
        leaseUntil: new Date(Date.now() - 60_000),
      },
    });
    let calls = 0;
    await processIndexNowQueue(5, {
      submit: async (batch) => {
        calls += 1;
        return {
          submitted: true,
          attempts: [],
          batches: [{ urls: batch, ok: true, retryable: false, status: 202 }],
        };
      },
    });
    assert.equal(calls, 1);
    const row = await prisma.indexNowSubmission.findFirst();
    assert.equal(row?.status, "success");
  });
});
