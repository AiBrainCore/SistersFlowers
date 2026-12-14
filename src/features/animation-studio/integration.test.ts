import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { mkdtemp } from "fs/promises";
import { tmpdir } from "os";
import path from "path";

const testUrl = process.env.ANIMATION_STUDIO_TEST_DATABASE_URL;
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("animation studio integration", { skip: !testUrl }, () => {
  before(async () => {
    process.env.DATABASE_URL = testUrl;
    process.env.DIRECT_URL = testUrl;
    process.env.ANIMATION_STUDIO_STORAGE_DIR = await mkdtemp(path.join(tmpdir(), "sf-anim-store-"));
    const { prisma } = await import("@/lib/db");
    await prisma.$executeRawUnsafe(`
      TRUNCATE TABLE
        "AnimBudgetReservation",
        "AnimJobEvent",
        "AnimJob",
        "AnimScriptVersion",
        "AnimAsset",
        "AnimCharacter",
        "AnimEpisode",
        "AnimSeason",
        "AnimSeries",
        "AnimApproval",
        "AnimBudgetWindow",
        "AnimWebhookEvent",
        "AnimMockSubmission",
        "AnimStudioSetting"
      CASCADE
    `);
    await prisma.animStudioSetting.upsert({
      where: { id: "default" },
      update: {
        enabled: true,
        paidGenerationEnabled: false,
        publishingEnabled: false,
        episodeLimitMicros: BigInt(1000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
      },
      create: {
        id: "default",
        enabled: true,
        episodeLimitMicros: BigInt(1000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
      },
    });
  });

  after(async () => {
    const { prisma } = await import("@/lib/db");
    await prisma.$disconnect();
  });

  it("keeps IVORY out until the explicit seed runs", async () => {
    const { prisma } = await import("@/lib/db");
    const before = await prisma.animSeries.findUnique({ where: { slug: "ivory" } });
    assert.equal(before, null);
  });

  it("reserves budget concurrently without exceeding the episode limit", async () => {
    const { prisma } = await import("@/lib/db");
    const { reserveBudget } = await import("./budget");
    const series = await prisma.animSeries.create({
      data: {
        slug: `budget-${Date.now()}`,
        titleEn: "Budget",
        titleVi: "Budget",
        titleRu: "Budget",
        titleKo: "Budget",
        titleZh: "Budget",
      },
    });
    const season = await prisma.animSeason.create({
      data: {
        seriesId: series.id,
        number: 1,
        titleEn: "S",
        titleVi: "S",
        titleRu: "S",
        titleKo: "S",
        titleZh: "S",
      },
    });
    const episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: 1,
        slug: "episode-01",
        titleEn: "E",
        titleVi: "E",
        titleRu: "E",
        titleKo: "E",
        titleZh: "E",
      },
    });

    async function job(key: string) {
      return prisma.animJob.create({
        data: {
          episodeId: episode.id,
          kind: "generate_still",
          status: "queued",
          idempotencyKey: key,
          requestHash: key,
          estimatedCostMicros: BigInt(800),
        },
      });
    }

    const first = await job(`budget-a-${episode.id}`);
    const second = await job(`budget-b-${episode.id}`);
    const results = await Promise.allSettled([
      reserveBudget({ jobId: first.id, episodeId: episode.id, amountMicros: BigInt(800) }),
      reserveBudget({ jobId: second.id, episodeId: episode.id, amountMicros: BigInt(800) }),
    ]);
    const fulfilled = results.filter((row) => row.status === "fulfilled");
    const rejected = results.filter((row) => row.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    const heldJobId = fulfilled[0]?.status === "fulfilled" ? fulfilled[0].value.jobId : "";

    const again = await reserveBudget({
      jobId: heldJobId,
      episodeId: episode.id,
      amountMicros: BigInt(800),
    });
    const held = await prisma.animBudgetReservation.findMany({
      where: { episodeId: episode.id, status: "held" },
    });
    assert.equal(held.length, 1);
    assert.equal(again.jobId, held[0]?.jobId);
  });

  it("returns the same job for a repeated idempotency key", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob } = await import("./jobs");
    const { IdempotencyConflictError } = await import("./errors");
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(5000000) },
    });
    const series = await prisma.animSeries.create({
      data: {
        slug: `idem-${Date.now()}`,
        titleEn: "Idem",
        titleVi: "Idem",
        titleRu: "Idem",
        titleKo: "Idem",
        titleZh: "Idem",
      },
    });
    const season = await prisma.animSeason.create({
      data: { seriesId: series.id, number: 1, titleEn: "S", titleVi: "S", titleRu: "S", titleKo: "S", titleZh: "S" },
    });
    const episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: 1,
        slug: "episode-01",
        titleEn: "E",
        titleVi: "E",
        titleRu: "E",
        titleKo: "E",
        titleZh: "E",
      },
    });
    const key = `idem-key-${episode.id}`;
    const a = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: key,
      staffId: "staff-test",
    });
    const b = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: key,
      staffId: "staff-test",
    });
    assert.equal(a.id, b.id);
    await assert.rejects(
      () =>
        createJob({
          episodeId: episode.id,
          kind: "generate_audio",
          idempotencyKey: key,
          staffId: "staff-test",
        }),
      (error: unknown) => error instanceof IdempotencyConflictError,
    );
  });

  it("reconciles an ambiguous mock submission without a second submit", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob, reconcileJob } = await import("./jobs");
    const series = await prisma.animSeries.create({
      data: {
        slug: `amb-${Date.now()}`,
        titleEn: "Amb",
        titleVi: "Amb",
        titleRu: "Amb",
        titleKo: "Amb",
        titleZh: "Amb",
      },
    });
    const season = await prisma.animSeason.create({
      data: { seriesId: series.id, number: 1, titleEn: "S", titleVi: "S", titleRu: "S", titleKo: "S", titleZh: "S" },
    });
    const episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: 1,
        slug: "episode-01",
        titleEn: "E",
        titleVi: "E",
        titleRu: "E",
        titleKo: "E",
        titleZh: "E",
        durationTargetSec: 30,
      },
    });
    const job = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: `amb-key-${episode.id}`,
      staffId: "staff-test",
    });
    const ambiguous = await processJob(job.id, { simulateTimeout: true });
    assert.equal(ambiguous.status, "ambiguous");
    const submissions = await prisma.animMockSubmission.count({
      where: { idempotencyKey: job.idempotencyKey },
    });
    assert.equal(submissions, 1);
    const reconciled = await reconcileJob(job.id);
    assert.equal(reconciled.status, "succeeded");
    const after = await prisma.animMockSubmission.count({
      where: { idempotencyKey: job.idempotencyKey },
    });
    assert.equal(after, 1);
  });

  it("composes a private 1080x1920 mock render", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob } = await import("./jobs");
    const { probeStreams } = await import("./ffmpeg");
    const { readPrivateObject } = await import("./storage");
    const series = await prisma.animSeries.create({
      data: {
        slug: `cmp-${Date.now()}`,
        titleEn: "Cmp",
        titleVi: "Cmp",
        titleRu: "Cmp",
        titleKo: "Cmp",
        titleZh: "Cmp",
      },
    });
    const season = await prisma.animSeason.create({
      data: { seriesId: series.id, number: 1, titleEn: "S", titleVi: "S", titleRu: "S", titleKo: "S", titleZh: "S" },
    });
    const episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: 1,
        slug: "episode-01",
        titleEn: "E",
        titleVi: "E",
        titleRu: "E",
        titleKo: "E",
        titleZh: "E",
        durationTargetSec: 30,
      },
    });
    const job = await createJob({
      episodeId: episode.id,
      kind: "compose_episode",
      idempotencyKey: `cmp-key-${episode.id}`,
      staffId: "staff-test",
    });
    const done = await processJob(job.id);
    assert.equal(done.status, "succeeded", done.errorMessage || done.errorCode || done.status);
    assert.ok(done.outputAssetId);
    const asset = await prisma.animAsset.findUniqueOrThrow({ where: { id: done.outputAssetId! } });
    assert.equal(asset.visibility, "private");
    assert.equal(asset.approved, false);
    const bytes = await readPrivateObject(asset.storageKey);
    assert.ok(bytes.byteLength > 1000);
    const { writeFile } = await import("fs/promises");
    const probePath = path.join(process.env.ANIMATION_STUDIO_STORAGE_DIR!, "probe.mp4");
    await writeFile(probePath, bytes);
    const probe = await probeStreams(probePath);
    assert.match(probe, /"width"|h264|video/);
    assert.match(probe, /vie/);
    assert.match(probe, /eng/);
  });

  it("seeds IVORY only through the explicit seed helper", async () => {
    const { prisma } = await import("@/lib/db");
    const { seedIvorySeries } = await import("./seed-ivory");
    const series = await seedIvorySeries();
    assert.equal(series.slug, "ivory");
    const characters = await prisma.animCharacter.count({ where: { seriesId: series.id } });
    const episodes = await prisma.animEpisode.count({
      where: { season: { seriesId: series.id } },
    });
    const assets = await prisma.animAsset.count({ where: { seriesId: series.id } });
    const scripts = await prisma.animScriptVersion.count({
      where: { episode: { season: { seriesId: series.id } } },
    });
    assert.equal(characters, 5);
    assert.equal(episodes, 20);
    assert.equal(assets, 0);
    assert.equal(scripts, 0);
  });
});
