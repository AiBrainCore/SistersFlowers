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
        "AnimStudioSetting",
        "AnimComposeLock",
        "AnimEpisodeProduction"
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
    const oliver = await prisma.animCharacter.findFirst({
      where: { seriesId: series.id, key: "oliver" },
    });
    const cookie = await prisma.animCharacter.findFirst({
      where: { seriesId: series.id, key: "cookie" },
    });
    assert.equal(cookie?.nameEn, "Cookie");
    assert.equal(oliver, null);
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

  it("does not restore Cookie on an existing Oliver character until an owner confirms", async () => {
    const { prisma } = await import("@/lib/db");
    const { previewIvoryReconciliation, applyIvoryCharacterReconciliation } = await import(
      "./ivory-reconcile"
    );
    const { seedIvorySeries } = await import("./seed-ivory");
    const series = await prisma.animSeries.findUniqueOrThrow({ where: { slug: "ivory" } });
    const cookie = await prisma.animCharacter.findFirstOrThrow({
      where: { seriesId: series.id, key: "cookie" },
    });
    await prisma.animCharacter.update({
      where: { id: cookie.id },
      data: { key: "oliver", nameEn: "Oliver", nameVi: "Oliver", nameRu: "Oliver", nameKo: "Oliver", nameZh: "Oliver" },
    });
    const unchanged = await seedIvorySeries();
    assert.equal(unchanged.id, series.id);
    const stillOliver = await prisma.animCharacter.findUniqueOrThrow({ where: { id: cookie.id } });
    assert.equal(stillOliver.key, "oliver");
    const preview = await previewIvoryReconciliation();
    assert.equal(preview.oliverPresent, true);
    assert.equal(preview.renameBlocked, false);
    assert.equal(preview.oliverCharacterId, cookie.id);
    await assert.rejects(() =>
      applyIvoryCharacterReconciliation({ confirmation: "nope", staffId: "owner" }),
    );
    const afterReject = await prisma.animCharacter.findUniqueOrThrow({ where: { id: cookie.id } });
    assert.equal(afterReject.key, "oliver");
    await prisma.animCharacter.create({
      data: {
        seriesId: series.id,
        key: "cookie",
        nameEn: "Cookie",
        nameVi: "Cookie",
        nameRu: "Cookie",
        nameKo: "Cookie",
        nameZh: "Cookie",
        roleNote: "Olive tree",
      },
    });
    const blocked = await previewIvoryReconciliation();
    assert.equal(blocked.renameBlocked, true);
    await assert.rejects(() =>
      applyIvoryCharacterReconciliation({ confirmation: "RENAME_OLIVER_TO_COOKIE", staffId: "owner" }),
    );
    const duplicate = await prisma.animCharacter.findFirstOrThrow({
      where: { seriesId: series.id, key: "cookie", id: { not: cookie.id } },
    });
    await prisma.animCharacter.delete({ where: { id: duplicate.id } });
    const renamed = await applyIvoryCharacterReconciliation({
      confirmation: "RENAME_OLIVER_TO_COOKIE",
      staffId: "owner",
    });
    assert.equal(renamed.id, cookie.id);
    assert.equal(renamed.key, "cookie");
    assert.equal(renamed.nameEn, "Cookie");
    const count = await prisma.animCharacter.count({ where: { seriesId: series.id } });
    assert.equal(count, 5);
  });

  it("captures and releases a reservation once under parallel calls", async () => {
    const { prisma } = await import("@/lib/db");
    const { reserveBudget, captureBudget, releaseBudget } = await import("./budget");
    const series = await prisma.animSeries.create({
      data: {
        slug: `cap-${Date.now()}`,
        titleEn: "Cap",
        titleVi: "Cap",
        titleRu: "Cap",
        titleKo: "Cap",
        titleZh: "Cap",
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
    const job = await prisma.animJob.create({
      data: {
        episodeId: episode.id,
        kind: "generate_still",
        status: "queued",
        idempotencyKey: `cap-key-${episode.id}`,
        requestHash: "cap",
        estimatedCostMicros: BigInt(800),
      },
    });
    await reserveBudget({ jobId: job.id, episodeId: episode.id, amountMicros: BigInt(800) });
    await Promise.all([
      captureBudget(job.id, BigInt(500)),
      captureBudget(job.id, BigInt(500)),
      captureBudget(job.id, BigInt(500)),
    ]);
    const captured = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: job.id } });
    assert.equal(captured.status, "captured");
    assert.equal(captured.capturedMicros, BigInt(500));
    const window = await prisma.animBudgetWindow.findUniqueOrThrow({
      where: { id: `episode:${episode.id}` },
    });
    assert.equal(window.reservedMicros, BigInt(0));
    assert.equal(window.spentMicros, BigInt(500));

    const job2 = await prisma.animJob.create({
      data: {
        episodeId: episode.id,
        kind: "generate_still",
        status: "queued",
        idempotencyKey: `rel-key-${episode.id}`,
        requestHash: "rel",
        estimatedCostMicros: BigInt(700),
      },
    });
    await reserveBudget({ jobId: job2.id, episodeId: episode.id, amountMicros: BigInt(700) });
    await Promise.all([releaseBudget(job2.id), releaseBudget(job2.id), captureBudget(job2.id, BigInt(100))]);
    const raced = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: job2.id } });
    assert.ok(raced.status === "released" || raced.status === "captured");
    const after = await prisma.animBudgetWindow.findUniqueOrThrow({
      where: { id: `episode:${episode.id}` },
    });
    assert.equal(after.reservedMicros, BigInt(0));
    if (raced.status === "released") assert.equal(after.spentMicros, BigInt(500));
    else assert.equal(after.spentMicros, BigInt(600));
    assert.ok(after.reservedMicros >= BigInt(0));
  });

  it("allocates distinct script versions when saves race", async () => {
    const { prisma } = await import("@/lib/db");
    const { saveScriptVersion } = await import("./catalog");
    const series = await prisma.animSeries.create({
      data: {
        slug: `scr-${Date.now()}`,
        titleEn: "Scr",
        titleVi: "Scr",
        titleRu: "Scr",
        titleKo: "Scr",
        titleZh: "Scr",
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
    const saved = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        saveScriptVersion({
          episodeId: episode.id,
          body: `Draft ${index} body`,
          staffId: "staff-test",
        }),
      ),
    );
    const versions = saved.map((row) => row.version).sort((a, b) => a - b);
    assert.deepEqual(versions, [1, 2, 3, 4, 5, 6]);
  });

  it("keeps an approved paid job pending activation", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, decidePaidGeneration, processQueuedJobs, processJob } = await import("./jobs");
    const series = await prisma.animSeries.create({
      data: {
        slug: `paid-${Date.now()}`,
        titleEn: "Paid",
        titleVi: "Paid",
        titleRu: "Paid",
        titleKo: "Paid",
        titleZh: "Paid",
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
    const job = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: `paid-key-${episode.id}`,
      paid: true,
      staffId: "staff-test",
    });
    assert.equal(job.status, "awaiting_approval");
    assert.equal(job.estimatedCostMicros, BigInt(0));
    assert.match(job.consentScope, /^paid_generation:openai_video:generate_still:/);
    const decided = await decidePaidGeneration({ jobId: job.id, staffId: "owner", approve: true });
    assert.equal(decided.status, "approved_pending_activation");
    assert.equal(decided.consentScope, job.consentScope);
    await processQueuedJobs(3);
    const after = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(after.status, "approved_pending_activation");
    await assert.rejects(() => processJob(job.id));
    const reservation = await prisma.animBudgetReservation.findUnique({ where: { jobId: job.id } });
    assert.equal(reservation, null);
  });

  it("submits a queued job once when two workers race", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob } = await import("./jobs");
    const series = await prisma.animSeries.create({
      data: {
        slug: `race-${Date.now()}`,
        titleEn: "Race",
        titleVi: "Race",
        titleRu: "Race",
        titleKo: "Race",
        titleZh: "Race",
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
    const job = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: `race-key-${episode.id}`,
      staffId: "staff-test",
    });
    await Promise.allSettled([processJob(job.id), processJob(job.id)]);
    const done = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(done.status, "succeeded", done.errorMessage || done.status);
    const submissions = await prisma.animMockSubmission.count({
      where: { idempotencyKey: job.idempotencyKey },
    });
    assert.equal(submissions, 1);
  });

  it("stops a stale worker after cancellation", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, cancelJob, heartbeatJob, transitionJob } = await import("./jobs");
    const { LeaseLostError } = await import("./errors");
    const series = await prisma.animSeries.create({
      data: {
        slug: `can-${Date.now()}`,
        titleEn: "Can",
        titleVi: "Can",
        titleRu: "Can",
        titleKo: "Can",
        titleZh: "Can",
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
    const job = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: `can-key-${episode.id}`,
      staffId: "staff-test",
    });
    await prisma.animJob.update({
      where: { id: job.id },
      data: {
        status: "reserved",
        claimToken: "stale-token",
        leaseUntil: new Date(Date.now() + 60_000),
      },
    });
    await cancelJob(job.id);
    assert.equal(await heartbeatJob(job.id, "stale-token"), false);
    await assert.rejects(
      () => transitionJob(job.id, "submitting", "stale_worker", {}, { claimToken: "stale-token" }),
      (error: unknown) => error instanceof LeaseLostError,
    );
    const cancelled = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(cancelled.status, "cancelled");
  });

  it("marks an expired submitting job ambiguous without a second submit", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, recoverJob } = await import("./jobs");
    const series = await prisma.animSeries.create({
      data: {
        slug: `exp-${Date.now()}`,
        titleEn: "Exp",
        titleVi: "Exp",
        titleRu: "Exp",
        titleKo: "Exp",
        titleZh: "Exp",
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
    const job = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: `exp-key-${episode.id}`,
      staffId: "staff-test",
    });
    await prisma.animMockSubmission.create({
      data: {
        idempotencyKey: job.idempotencyKey,
        providerJobId: `mock_exp_${episode.id}`.slice(0, 40),
        status: "submitted",
      },
    });
    await prisma.animJob.update({
      where: { id: job.id },
      data: {
        status: "submitting",
        claimToken: "crashed",
        leaseUntil: new Date(Date.now() - 1000),
      },
    });
    const recovered = await recoverJob(job.id);
    assert.equal(recovered?.status, "ambiguous");
    const submissions = await prisma.animMockSubmission.count({
      where: { idempotencyKey: job.idempotencyKey },
    });
    assert.equal(submissions, 1);
  });

  it("rejects webhook events that do not match the job provider", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob } = await import("./jobs");
    const { handleProviderWebhook, signWebhook } = await import("./webhooks");
    const series = await prisma.animSeries.create({
      data: {
        slug: `hook-${Date.now()}`,
        titleEn: "Hook",
        titleVi: "Hook",
        titleRu: "Hook",
        titleKo: "Hook",
        titleZh: "Hook",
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
    const job = await createJob({
      episodeId: episode.id,
      kind: "generate_still",
      idempotencyKey: `hook-key-${episode.id}`,
      staffId: "staff-test",
    });
    await prisma.animJob.update({
      where: { id: job.id },
      data: { status: "submitted", providerJobId: null },
    });
    const body = JSON.stringify({
      eventId: `evt-${episode.id}`,
      idempotencyKey: job.idempotencyKey,
      providerJobId: "provider-job-1",
      status: "running",
    });
    const signature = signWebhook("hook-secret", Math.floor(Date.now() / 1000), body);
    await assert.rejects(() =>
      handleProviderWebhook({
        provider: "openai_video",
        rawBody: body,
        signature,
        secret: "hook-secret",
      }),
    );
    const untouched = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(untouched.providerJobId, null);

    const accepted = await handleProviderWebhook({
      provider: "mock",
      rawBody: body,
      signature,
      secret: "hook-secret",
    });
    assert.equal(accepted.duplicate, false);
    const attached = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(attached.providerJobId, "provider-job-1");

    const replay = await handleProviderWebhook({
      provider: "mock",
      rawBody: body,
      signature: signWebhook("hook-secret", Math.floor(Date.now() / 1000), body),
      secret: "hook-secret",
    });
    assert.equal(replay.duplicate, true);

    const changed = JSON.stringify({
      eventId: `evt-${episode.id}`,
      idempotencyKey: job.idempotencyKey,
      providerJobId: "provider-job-2",
      status: "running",
    });
    await assert.rejects(() =>
      handleProviderWebhook({
        provider: "mock",
        rawBody: changed,
        signature: signWebhook("hook-secret", Math.floor(Date.now() / 1000), changed),
        secret: "hook-secret",
      }),
    );
    void processJob;
  });

  it("reports missing approved media and does not emit a mock episode", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob } = await import("./jobs");
    const { saveTimelineRevision, approveTimelineRevision } = await import("./timeline");
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(5000000) },
    });
    const series = await prisma.animSeries.create({
      data: {
        slug: `missing-${Date.now()}`,
        titleEn: "Missing",
        titleVi: "Missing",
        titleRu: "Missing",
        titleKo: "Missing",
        titleZh: "Missing",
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
    const timeline = await saveTimelineRevision({
      episodeId: episode.id,
      staffId: "staff-test",
      timeline: {
        durationMs: 30_000,
        scenes: [
          {
            title: "Shop closes",
            durationMs: 30_000,
            shots: [
              { durationMs: 15_000, cameraFraming: "wide", transition: "cut", transitionMs: 0 },
              { durationMs: 15_000, cameraFraming: "medium", transition: "cut", transitionMs: 0 },
            ],
          },
        ],
      },
    });
    await approveTimelineRevision({ timelineId: timeline.id, staffId: "owner-test" });
    await assert.rejects(
      () =>
        createJob({
          episodeId: episode.id,
          kind: "compose_timeline",
          idempotencyKey: `timeline-missing-${episode.id}`,
          staffId: "staff-test",
        }),
      (error: unknown) =>
        error instanceof Error &&
        "code" in error &&
        (error as { code?: string }).code === "missing_approved_media" &&
        /approved_script/.test(error.message),
    );
    const created = await prisma.animJob.count({
      where: { episodeId: episode.id, kind: "compose_timeline" },
    });
    assert.equal(created, 0);
    const renders = await prisma.animAsset.count({ where: { episodeId: episode.id, kind: "render" } });
    assert.equal(renders, 0);
  });

  it("composes approved shots with Vietnamese audio and English subtitles", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob, cancelJob } = await import("./jobs");
    const { storeUploadedAsset, approveAsset, saveScriptVersion, approveScriptVersion } = await import("./catalog");
    const { saveTimelineRevision, approveTimelineRevision } = await import("./timeline");
    const { sampleFrameRgb, probeTimelineOutput } = await import("./timeline-compose");
    const { readPrivateObject } = await import("./storage");
    const sharp = (await import("sharp")).default;
    const { mkdtemp, readFile, rm } = await import("fs/promises");
    const { tmpdir } = await import("os");
    const path = await import("path");
    const { spawn } = await import("child_process");

    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: {
        episodeLimitMicros: BigInt(5000000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
      },
    });

    const series = await prisma.animSeries.create({
      data: {
        slug: `timeline-${Date.now()}`,
        titleEn: "Timeline",
        titleVi: "Timeline",
        titleRu: "Timeline",
        titleKo: "Timeline",
        titleZh: "Timeline",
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

    const frameA = await sharp({
      create: { width: 720, height: 1280, channels: 3, background: { r: 31, g: 122, b: 77 } },
    })
      .composite([
        {
          input: await sharp({
            create: { width: 180, height: 180, channels: 3, background: { r: 240, g: 210, b: 40 } },
          })
            .png()
            .toBuffer(),
          left: 40,
          top: 40,
        },
      ])
      .png()
      .toBuffer();
    const frameB = await sharp({
      create: { width: 720, height: 1280, channels: 3, background: { r: 28, g: 64, b: 140 } },
    })
      .png()
      .toBuffer();

    const work = await mkdtemp(path.join(tmpdir(), "sf-anim-audio-"));
    const wavPath = path.join(work, "vi.wav");
    await new Promise<void>((resolve, reject) => {
      const child = spawn("ffmpeg", [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=520:sample_rate=44100:duration=30",
        "-ac",
        "1",
        wavPath,
      ]);
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("wav"))));
    });
    const wav = await readFile(wavPath);
    await rm(work, { recursive: true, force: true });

    const assetA = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: episode.id,
      kind: "frame",
      mimeType: "image/png",
      bytes: frameA,
    });
    const assetB = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: episode.id,
      kind: "frame",
      mimeType: "image/png",
      bytes: frameB,
    });
    const audio = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: episode.id,
      kind: "audio",
      mimeType: "audio/wav",
      bytes: wav,
    });
    assert.equal(assetA.approved, false);
    await approveAsset(assetA.id);
    await approveAsset(assetB.id);
    await approveAsset(audio.id);

    const script = await saveScriptVersion({
      episodeId: episode.id,
      body: "Working beat notes for the compositor test.",
      staffId: "staff-test",
    });
    await approveScriptVersion({ scriptId: script.id, staffId: "owner-test" });

    const timeline = await saveTimelineRevision({
      episodeId: episode.id,
      staffId: "staff-test",
      timeline: {
        durationMs: 30_000,
        audioAssetId: audio.id,
        scenes: [
          {
            title: "Shop closes",
            durationMs: 30_000,
            shots: [
              {
                durationMs: 15_000,
                cameraFraming: "wide",
                assetId: assetA.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Cửa hàng đã đóng." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "The shop is closed." }],
              },
              {
                durationMs: 15_000,
                cameraFraming: "medium",
                assetId: assetB.id,
                transition: "fade",
                transitionMs: 300,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Có tiếng gõ cửa." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "Someone knocks." }],
              },
            ],
          },
        ],
      },
    });
    await approveTimelineRevision({ timelineId: timeline.id, staffId: "owner-test" });

    const cancelled = await createJob({
      episodeId: episode.id,
      kind: "compose_timeline",
      idempotencyKey: `timeline-cancel-${episode.id}`,
      staffId: "staff-test",
    });
    await cancelJob(cancelled.id);
    const afterCancel = await processJob(cancelled.id);
    assert.equal(afterCancel.status, "cancelled");
    assert.equal(afterCancel.outputAssetId, null);

    const job = await createJob({
      episodeId: episode.id,
      kind: "compose_timeline",
      idempotencyKey: `timeline-ok-${episode.id}`,
      staffId: "staff-test",
    });
    const finished = await processJob(job.id);
    assert.equal(finished.status, "succeeded");
    assert.ok(finished.outputAssetId);
    const render = await prisma.animAsset.findUniqueOrThrow({ where: { id: finished.outputAssetId! } });
    assert.equal(render.visibility, "private");
    assert.equal(render.approved, false);
    const bytes = await readPrivateObject(render.storageKey);
    const outDir = await mkdtemp(path.join(tmpdir(), "sf-anim-out-"));
    const outPath = path.join(outDir, "episode.mp4");
    const { writeFile } = await import("fs/promises");
    await writeFile(outPath, bytes);
    const probe = await probeTimelineOutput(outPath, 30);
    assert.equal(probe.width, 1080);
    assert.equal(probe.height, 1920);
    assert.equal(probe.videoCodec, "h264");
    assert.equal(probe.hasAudio, true);
    assert.equal(probe.hasSubtitles, true);
    const frame = await sampleFrameRgb(outPath, 2);
    const offset = (120 * 1080 + 540) * 3;
    const red = frame[offset];
    const green = frame[offset + 1];
    const blue = frame[offset + 2];
    assert.ok(green > red + 20, `expected shot color, got ${red},${green},${blue}`);
    assert.ok(green > blue);
    await rm(outDir, { recursive: true, force: true });

    const { animationStorageRoot } = await import("./storage");
    const originalFrame = await readPrivateObject(assetA.storageKey);
    await writeFile(path.join(animationStorageRoot(), assetA.storageKey), Buffer.alloc(originalFrame.byteLength, 7));
    const broken = await createJob({
      episodeId: episode.id,
      kind: "compose_timeline",
      idempotencyKey: `timeline-broken-${episode.id}`,
      staffId: "staff-test",
    });
    await assert.rejects(() => processJob(broken.id));
    const failedRender = await prisma.animJob.findUniqueOrThrow({ where: { id: broken.id } });
    assert.equal(failedRender.status, "failed");
    assert.equal(failedRender.errorCode, "asset_checksum_mismatch");
    assert.equal(failedRender.outputAssetId, null);
    assert.equal(finished.billedCostMicros, BigInt(0));
    assert.equal(finished.costKind, "internal");
    assert.equal(finished.composeManifestHash.length, 64);

    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(1000) },
    });
    const limited = await createJob({
      episodeId: episode.id,
      kind: "compose_timeline",
      idempotencyKey: `timeline-budget-${episode.id}`,
      staffId: "staff-test",
    });
    const budgeted = await processJob(limited.id);
    assert.equal(budgeted.status, "failed");
    assert.equal(budgeted.errorCode, "budget_exceeded");
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(5000000) },
    });
  });

  it("rejects incomplete voice, a changed approval snapshot, and a busy compose slot", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob } = await import("./jobs");
    const { storeUploadedAsset, approveAsset, saveScriptVersion, approveScriptVersion } = await import("./catalog");
    const { saveTimelineRevision, approveTimelineRevision } = await import("./timeline");
    const { inspectTimelineReadiness } = await import("./timeline-readiness");
    const sharp = (await import("sharp")).default;
    const { mkdtemp, readFile, rm, writeFile } = await import("fs/promises");
    const { tmpdir } = await import("os");
    const path = await import("path");
    const { spawn } = await import("child_process");

    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(5000000) },
    });

    async function wavBytes(filter: string, duration: number) {
      const work = await mkdtemp(path.join(tmpdir(), "sf-anim-audit-"));
      const wavPath = path.join(work, "clip.wav");
      await new Promise<void>((resolve, reject) => {
        const child = spawn("ffmpeg", ["-y", "-f", "lavfi", "-i", filter, "-ac", "1", "-t", String(duration), wavPath]);
        child.on("error", reject);
        child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("wav"))));
      });
      const bytes = await readFile(wavPath);
      await rm(work, { recursive: true, force: true });
      return bytes;
    }

    const series = await prisma.animSeries.create({
      data: {
        slug: `audit-${Date.now()}`,
        titleEn: "Audit",
        titleVi: "Audit",
        titleRu: "Audit",
        titleKo: "Audit",
        titleZh: "Audit",
      },
    });
    const season = await prisma.animSeason.create({
      data: { seriesId: series.id, number: 1, titleEn: "S", titleVi: "S", titleRu: "S", titleKo: "S", titleZh: "S" },
    });

    async function episodeWithMedia(label: string) {
      const episode = await prisma.animEpisode.create({
        data: {
          seasonId: season.id,
          number: label === "voice" ? 1 : label === "master" ? 2 : label === "snap" ? 3 : label === "busy" ? 4 : 5,
          slug: `episode-${label}`,
          titleEn: "E",
          titleVi: "E",
          titleRu: "E",
          titleKo: "E",
          titleZh: "E",
        },
      });
      const frame = await sharp({
        create: { width: 360, height: 640, channels: 3, background: { r: 40, g: 90, b: 50 } },
      })
        .png()
        .toBuffer();
      const assetA = await storeUploadedAsset({
        seriesId: series.id,
        episodeId: episode.id,
        kind: "frame",
        mimeType: "image/png",
        bytes: frame,
      });
      const assetB = await storeUploadedAsset({
        seriesId: series.id,
        episodeId: episode.id,
        kind: "frame",
        mimeType: "image/png",
        bytes: await sharp({
          create: { width: 360, height: 640, channels: 3, background: { r: 30, g: 40, b: 120 } },
        })
          .png()
          .toBuffer(),
      });
      await approveAsset(assetA.id);
      await approveAsset(assetB.id);
      const script = await saveScriptVersion({
        episodeId: episode.id,
        body: "Audit beat notes.",
        staffId: "staff-test",
      });
      await approveScriptVersion({ scriptId: script.id, staffId: "owner-test" });
      return { episode, assetA, assetB };
    }

    const voiceCase = await episodeWithMedia("voice");
    const chunk = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: voiceCase.episode.id,
      kind: "audio",
      mimeType: "audio/wav",
      bytes: await wavBytes("sine=frequency=520:sample_rate=44100:duration=1.2", 1.2),
    });
    await approveAsset(chunk.id);
    const partial = await saveTimelineRevision({
      episodeId: voiceCase.episode.id,
      staffId: "staff-test",
      timeline: {
        durationMs: 30_000,
        scenes: [
          {
            title: "Shop closes",
            durationMs: 30_000,
            shots: [
              {
                durationMs: 15_000,
                cameraFraming: "wide",
                assetId: voiceCase.assetA.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [
                  { language: "vi", startMs: 0, endMs: 2500, text: "Cửa hàng đã đóng.", audioAssetId: chunk.id },
                ],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "The shop is closed." }],
              },
              {
                durationMs: 15_000,
                cameraFraming: "medium",
                assetId: voiceCase.assetB.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Có tiếng gõ cửa." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "Someone knocks." }],
              },
            ],
          },
        ],
      },
    });
    await approveTimelineRevision({ timelineId: partial.id, staffId: "owner-test" });
    const partialReady = await inspectTimelineReadiness(voiceCase.episode.id);
    assert.equal("missing" in partialReady, true);
    if ("missing" in partialReady) assert.equal(partialReady.missing.some((item) => item.startsWith("missing_voice")), true);
    await assert.rejects(
      () =>
        createJob({
          episodeId: voiceCase.episode.id,
          kind: "compose_timeline",
          idempotencyKey: `audit-voice-${voiceCase.episode.id}`,
          staffId: "staff-test",
        }),
      (error: unknown) =>
        error instanceof Error &&
        "code" in error &&
        (error as { code?: string }).code === "missing_approved_media" &&
        /missing_voice/.test(error.message),
    );
    const partialCreated = await prisma.animJob.count({
      where: { episodeId: voiceCase.episode.id, kind: "compose_timeline" },
    });
    assert.equal(partialCreated, 0);

    const masterCase = await episodeWithMedia("master");
    const silentTail = path.join(process.env.ANIMATION_STUDIO_STORAGE_DIR!, `silent-${masterCase.episode.id}.wav`);
    const tonePath = path.join(process.env.ANIMATION_STUDIO_STORAGE_DIR!, `tone-${masterCase.episode.id}.wav`);
    const gapPath = path.join(process.env.ANIMATION_STUDIO_STORAGE_DIR!, `gap-${masterCase.episode.id}.wav`);
    await writeFile(tonePath, await wavBytes("sine=frequency=520:sample_rate=44100:duration=15", 15));
    await writeFile(gapPath, await wavBytes("anullsrc=r=44100:cl=mono", 15));
    await new Promise<void>((resolve, reject) => {
      const child = spawn("ffmpeg", [
        "-y",
        "-i",
        tonePath,
        "-i",
        gapPath,
        "-filter_complex",
        "[0:a][1:a]concat=n=2:v=0:a=1[a]",
        "-map",
        "[a]",
        silentTail,
      ]);
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("concat"))));
    });
    const master = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: masterCase.episode.id,
      kind: "audio",
      mimeType: "audio/wav",
      bytes: await readFile(silentTail),
    });
    await approveAsset(master.id);
    const masterTimeline = await saveTimelineRevision({
      episodeId: masterCase.episode.id,
      staffId: "staff-test",
      timeline: {
        durationMs: 30_000,
        audioAssetId: master.id,
        scenes: [
          {
            title: "Shop closes",
            durationMs: 30_000,
            shots: [
              {
                durationMs: 15_000,
                cameraFraming: "wide",
                assetId: masterCase.assetA.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 1000, endMs: 3500, text: "Cửa hàng đã đóng." }],
                subtitles: [{ language: "en", startMs: 1000, endMs: 3500, text: "The shop is closed." }],
              },
              {
                durationMs: 15_000,
                cameraFraming: "medium",
                assetId: masterCase.assetB.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 1000, endMs: 3500, text: "Có tiếng gõ cửa." }],
                subtitles: [{ language: "en", startMs: 1000, endMs: 3500, text: "Someone knocks." }],
              },
            ],
          },
        ],
      },
    });
    await approveTimelineRevision({ timelineId: masterTimeline.id, staffId: "owner-test" });
    const masterReady = await inspectTimelineReadiness(masterCase.episode.id);
    assert.equal("missing" in masterReady, true);
    if ("missing" in masterReady) {
      assert.equal(masterReady.missing.some((item) => item.startsWith("master_unvoiced")), true);
    }

    const snapCase = await episodeWithMedia("snap");
    const snapAudio = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: snapCase.episode.id,
      kind: "audio",
      mimeType: "audio/wav",
      bytes: await wavBytes("sine=frequency=480:sample_rate=44100:duration=30", 30),
    });
    await approveAsset(snapAudio.id);
    const snapTimeline = await saveTimelineRevision({
      episodeId: snapCase.episode.id,
      staffId: "staff-test",
      timeline: {
        durationMs: 30_000,
        audioAssetId: snapAudio.id,
        scenes: [
          {
            title: "Shop closes",
            durationMs: 30_000,
            shots: [
              {
                durationMs: 15_000,
                cameraFraming: "wide",
                assetId: snapCase.assetA.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Cửa hàng đã đóng." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "The shop is closed." }],
              },
              {
                durationMs: 15_000,
                cameraFraming: "medium",
                assetId: snapCase.assetB.id,
                transition: "fade",
                transitionMs: 300,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Có tiếng gõ cửa." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "Someone knocks." }],
              },
            ],
          },
        ],
      },
    });
    await approveTimelineRevision({ timelineId: snapTimeline.id, staffId: "owner-test" });
    const snapJob = await createJob({
      episodeId: snapCase.episode.id,
      kind: "compose_timeline",
      idempotencyKey: `audit-snap-${snapCase.episode.id}`,
      staffId: "staff-test",
    });
    assert.equal(snapJob.composeManifestHash.length, 64);
    const again = await createJob({
      episodeId: snapCase.episode.id,
      kind: "compose_timeline",
      idempotencyKey: `audit-snap-${snapCase.episode.id}`,
      staffId: "staff-test",
    });
    assert.equal(again.id, snapJob.id);
    await prisma.animAsset.update({ where: { id: snapCase.assetA.id }, data: { approved: false } });
    await assert.rejects(() => processJob(snapJob.id));
    const snapFailed = await prisma.animJob.findUniqueOrThrow({ where: { id: snapJob.id } });
    assert.equal(snapFailed.status, "failed");
    assert.equal(snapFailed.errorCode, "timeline_snapshot_changed");
    assert.equal(snapFailed.outputAssetId, null);
    await prisma.animAsset.update({ where: { id: snapCase.assetA.id }, data: { approved: true } });

    const busyCase = await episodeWithMedia("busy");
    const busyAudio = await storeUploadedAsset({
      seriesId: series.id,
      episodeId: busyCase.episode.id,
      kind: "audio",
      mimeType: "audio/wav",
      bytes: await wavBytes("sine=frequency=480:sample_rate=44100:duration=30", 30),
    });
    await approveAsset(busyAudio.id);
    const busyTimeline = await saveTimelineRevision({
      episodeId: busyCase.episode.id,
      staffId: "staff-test",
      timeline: {
        durationMs: 30_000,
        audioAssetId: busyAudio.id,
        scenes: [
          {
            title: "Shop closes",
            durationMs: 30_000,
            shots: [
              {
                durationMs: 15_000,
                cameraFraming: "wide",
                assetId: busyCase.assetA.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Cửa hàng đã đóng." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "The shop is closed." }],
              },
              {
                durationMs: 15_000,
                cameraFraming: "medium",
                assetId: busyCase.assetB.id,
                transition: "cut",
                transitionMs: 0,
                dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Có tiếng gõ cửa." }],
                subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "Someone knocks." }],
              },
            ],
          },
        ],
      },
    });
    await approveTimelineRevision({ timelineId: busyTimeline.id, staffId: "owner-test" });
    await prisma.$executeRaw`
      INSERT INTO "AnimComposeLock" ("id", "holder", "leaseUntil")
      VALUES ('timeline', 'other-worker', NOW() + INTERVAL '10 minutes')
      ON CONFLICT ("id") DO UPDATE SET "holder" = 'other-worker', "leaseUntil" = NOW() + INTERVAL '10 minutes'
    `;
    try {
      const busyJob = await createJob({
        episodeId: busyCase.episode.id,
        kind: "compose_timeline",
        idempotencyKey: `audit-busy-${busyCase.episode.id}`,
        staffId: "staff-test",
      });
      await assert.rejects(() => processJob(busyJob.id));
      const busyFailed = await prisma.animJob.findUniqueOrThrow({ where: { id: busyJob.id } });
      assert.equal(busyFailed.errorCode, "ffmpeg_busy");
      assert.equal(busyFailed.outputAssetId, null);
    } finally {
      await prisma.$executeRaw`
        UPDATE "AnimComposeLock" SET "holder" = '', "leaseUntil" = NOW() WHERE "id" = 'timeline'
      `;
    }
  });

  it("cross-dissolves adjacent shots and fades through black", async () => {
    const { prisma } = await import("@/lib/db");
    const { createJob, processJob } = await import("./jobs");
    const { storeUploadedAsset, approveAsset, saveScriptVersion, approveScriptVersion } = await import("./catalog");
    const { saveTimelineRevision, approveTimelineRevision } = await import("./timeline");
    const { sampleFrameRgb } = await import("./timeline-compose");
    const { readPrivateObject } = await import("./storage");
    const sharp = (await import("sharp")).default;
    const { mkdtemp, readFile, rm, writeFile } = await import("fs/promises");
    const { tmpdir } = await import("os");
    const path = await import("path");
    const { spawn } = await import("child_process");

    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(8000000) },
    });

    const work = await mkdtemp(path.join(tmpdir(), "sf-anim-tone-"));
    const wavPath = path.join(work, "vi.wav");
    await new Promise<void>((resolve, reject) => {
      const child = spawn("ffmpeg", [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=520:sample_rate=44100:duration=30",
        "-ac",
        "1",
        wavPath,
      ]);
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error("wav"))));
    });
    const wav = await readFile(wavPath);
    await rm(work, { recursive: true, force: true });

    async function renderTransition(kind: "dissolve" | "fade", number: number) {
      const series = await prisma.animSeries.create({
        data: {
          slug: `${kind}-${Date.now()}-${number}`,
          titleEn: "Fx",
          titleVi: "Fx",
          titleRu: "Fx",
          titleKo: "Fx",
          titleZh: "Fx",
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
      const red = await storeUploadedAsset({
        seriesId: series.id,
        episodeId: episode.id,
        kind: "frame",
        mimeType: "image/png",
        bytes: await sharp({
          create: { width: 720, height: 1280, channels: 3, background: { r: 210, g: 24, b: 24 } },
        })
          .png()
          .toBuffer(),
      });
      const blue = await storeUploadedAsset({
        seriesId: series.id,
        episodeId: episode.id,
        kind: "frame",
        mimeType: "image/png",
        bytes: await sharp({
          create: { width: 720, height: 1280, channels: 3, background: { r: 24, g: 24, b: 210 } },
        })
          .png()
          .toBuffer(),
      });
      const audio = await storeUploadedAsset({
        seriesId: series.id,
        episodeId: episode.id,
        kind: "audio",
        mimeType: "audio/wav",
        bytes: wav,
      });
      await approveAsset(red.id);
      await approveAsset(blue.id);
      await approveAsset(audio.id);
      const script = await saveScriptVersion({
        episodeId: episode.id,
        body: "Transition check.",
        staffId: "staff-test",
      });
      await approveScriptVersion({ scriptId: script.id, staffId: "owner-test" });
      const timeline = await saveTimelineRevision({
        episodeId: episode.id,
        staffId: "staff-test",
        timeline: {
          durationMs: 30_000,
          audioAssetId: audio.id,
          scenes: [
            {
              title: "Shop closes",
              durationMs: 30_000,
              shots: [
                {
                  durationMs: 15_000,
                  cameraFraming: "wide",
                  assetId: red.id,
                  cropMode: "contain",
                  transition: "cut",
                  transitionMs: 0,
                  dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Cửa hàng đã đóng." }],
                  subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "The shop is closed." }],
                },
                {
                  durationMs: 15_000,
                  cameraFraming: "wide",
                  assetId: blue.id,
                  cropMode: "contain",
                  transition: kind,
                  transitionMs: kind === "dissolve" ? 800 : 600,
                  dialogue: [{ language: "vi", startMs: 0, endMs: 2500, text: "Có tiếng gõ cửa." }],
                  subtitles: [{ language: "en", startMs: 0, endMs: 2500, text: "Someone knocks." }],
                },
              ],
            },
          ],
        },
      });
      await approveTimelineRevision({ timelineId: timeline.id, staffId: "owner-test" });
      const job = await createJob({
        episodeId: episode.id,
        kind: "compose_timeline",
        idempotencyKey: `fx-${kind}-${episode.id}`,
        staffId: "staff-test",
      });
      const finished = await processJob(job.id);
      assert.equal(finished.status, "succeeded", finished.errorMessage || finished.errorCode || finished.status);
      const render = await prisma.animAsset.findUniqueOrThrow({ where: { id: finished.outputAssetId! } });
      const outDir = await mkdtemp(path.join(tmpdir(), "sf-anim-fx-"));
      const outPath = path.join(outDir, "episode.mp4");
      await writeFile(outPath, await readPrivateObject(render.storageKey));
      const mid = await sampleFrameRgb(outPath, kind === "dissolve" ? 15.4 : 15.08);
      const settled = await sampleFrameRgb(outPath, 18);
      await rm(outDir, { recursive: true, force: true });
      const offset = (960 * 1080 + 540) * 3;
      return {
        mid: [mid[offset], mid[offset + 1], mid[offset + 2]],
        settled: [settled[offset], settled[offset + 1], settled[offset + 2]],
        jobId: finished.id,
        storageKey: render.storageKey,
      };
    }

    const dissolved = await renderTransition("dissolve", 1);
    assert.ok(dissolved.mid[0] > 40, `dissolve should keep red, got ${dissolved.mid.join(",")}`);
    assert.ok(dissolved.mid[2] > 40, `dissolve should introduce blue, got ${dissolved.mid.join(",")}`);
    assert.ok(dissolved.settled[2] > dissolved.settled[0] + 30, `settled blue expected, got ${dissolved.settled.join(",")}`);

    const faded = await renderTransition("fade", 2);
    const midLight = faded.mid[0] + faded.mid[1] + faded.mid[2];
    const settledLight = faded.settled[0] + faded.settled[1] + faded.settled[2];
    assert.ok(midLight + 40 < settledLight, `fade should be darker mid-transition, got ${faded.mid.join(",")} vs ${faded.settled.join(",")}`);

    const first = await prisma.animAsset.findFirstOrThrow({ where: { storageKey: dissolved.storageKey } });
    const reused = await storeUploadedAsset({
      seriesId: first.seriesId || undefined,
      episodeId: first.episodeId || undefined,
      kind: "render",
      mimeType: "video/mp4",
      bytes: await readPrivateObject(first.storageKey),
      source: "compose",
      storageKey: dissolved.storageKey,
    });
    assert.equal(reused.id, first.id);
    const copies = await prisma.animAsset.count({ where: { storageKey: dissolved.storageKey } });
    assert.equal(copies, 1);
  });

  it("keeps a fenced compose lock from being renewed by a stale holder", async () => {
    const { prisma } = await import("@/lib/db");
    const { acquireComposeSlot, renewComposeSlot, releaseComposeSlot, assertComposeSlot } = await import(
      "./timeline-compose"
    );
    await prisma.$executeRaw`DELETE FROM "AnimComposeLock" WHERE "id" = 'timeline'`;
    const first = "holder-a";
    const fence = await acquireComposeSlot(first);
    await renewComposeSlot(first, fence);
    await assertComposeSlot(first, fence);
    await assert.rejects(() => acquireComposeSlot("holder-b"), (error: unknown) => {
      return error instanceof Error && "code" in error && (error as { code?: string }).code === "ffmpeg_busy";
    });
    await prisma.$executeRaw`
      UPDATE "AnimComposeLock" SET "leaseUntil" = NOW() - INTERVAL '1 second' WHERE "id" = 'timeline'
    `;
    const nextFence = await acquireComposeSlot("holder-b");
    assert.notEqual(nextFence, fence);
    await assert.rejects(() => renewComposeSlot(first, fence), (error: unknown) => {
      return error instanceof Error && "code" in error && (error as { code?: string }).code === "ffmpeg_lock_lost";
    });
    await renewComposeSlot("holder-b", nextFence);
    await releaseComposeSlot("holder-b", nextFence);
    await releaseComposeSlot(first, fence);
    const held = await prisma.$queryRaw<Array<{ holder: string }>>`
      SELECT "holder" FROM "AnimComposeLock" WHERE "id" = 'timeline'
    `;
    assert.equal(held[0]?.holder, "");
  });

  it("rejects an unpinned timeline job and a changed cue on a pinned job", async () => {
    const { prisma } = await import("@/lib/db");
    const { processJob } = await import("./jobs");
    const unpinned = await prisma.animJob.create({
      data: {
        episodeId: (await prisma.animEpisode.findFirstOrThrow({ orderBy: { createdAt: "desc" } })).id,
        kind: "compose_timeline",
        status: "queued",
        idempotencyKey: `unpinned-${Date.now()}`,
        requestHash: "unpinned",
        estimatedCostMicros: BigInt(250000),
        composeManifest: "",
        composeManifestHash: "",
      },
    });
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: { episodeLimitMicros: BigInt(8000000) },
    });
    await assert.rejects(() => processJob(unpinned.id));
    const failed = await prisma.animJob.findUniqueOrThrow({ where: { id: unpinned.id } });
    assert.equal(failed.status, "failed");
    assert.equal(failed.errorCode, "compose_manifest_required");
    assert.equal(failed.outputAssetId, null);
    assert.equal(failed.composeManifest, "");

    const { createJob } = await import("./jobs");
    const ready = await prisma.animEpisode.findFirstOrThrow({
      where: { slug: "episode-busy" },
      orderBy: { createdAt: "desc" },
    });
    const pinned = await createJob({
      episodeId: ready.id,
      kind: "compose_timeline",
      idempotencyKey: `cue-change-${ready.id}`,
      staffId: "staff-test",
    });
    const manifest = JSON.parse(pinned.composeManifest) as { timelineContentSha256?: string };
    assert.equal(manifest.timelineContentSha256?.length, 64);
    const cue = await prisma.animSubtitleCue.findFirstOrThrow({
      where: { shot: { scene: { timeline: { episodeId: ready.id, status: "approved" } } } },
    });
    await prisma.animSubtitleCue.update({
      where: { id: cue.id },
      data: { text: `${cue.text} later` },
    });
    await assert.rejects(() => processJob(pinned.id));
    const changed = await prisma.animJob.findUniqueOrThrow({ where: { id: pinned.id } });
    assert.equal(changed.status, "failed");
    assert.equal(changed.errorCode, "timeline_snapshot_changed");
    assert.equal(changed.outputAssetId, null);
  });

  it("fails a timeline render when approved media cannot be decoded by ffmpeg", async () => {
    const { composeApprovedTimeline } = await import("./timeline-compose");
    const { mkdtemp, rm } = await import("fs/promises");
    const { tmpdir } = await import("os");
    const path = await import("path");
    const workDir = await mkdtemp(path.join(tmpdir(), "sf-anim-bad-"));
    try {
      await assert.rejects(() =>
        composeApprovedTimeline({
          episodeId: "missing-episode",
          workDir,
          outputPath: path.join(workDir, "out.mp4"),
        }),
      );
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });

  async function creativeFixture(slug: string) {
    const { prisma } = await import("@/lib/db");
    const series = await prisma.animSeries.create({
      data: {
        slug,
        titleEn: "Synthetic",
        titleVi: "Synthetic",
        titleRu: "Synthetic",
        titleKo: "Synthetic",
        titleZh: "Synthetic",
      },
    });
    await prisma.animCharacter.create({
      data: {
        seriesId: series.id,
        key: "cookie",
        nameEn: "Cookie",
        nameVi: "Cookie",
        nameRu: "Cookie",
        nameKo: "Cookie",
        nameZh: "Cookie",
      },
    });
    const season = await prisma.animSeason.create({
      data: {
        seriesId: series.id,
        number: 1,
        titleEn: "Season 1",
        titleVi: "Mùa 1",
        titleRu: "Сезон 1",
        titleKo: "시즌 1",
        titleZh: "第1季",
      },
    });
    const episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: 1,
        slug: "episode-01",
        titleEn: "Episode 1",
        titleVi: "Tập 1",
        titleRu: "Серия 1",
        titleKo: "1화",
        titleZh: "第1集",
      },
    });
    return { series, season, episode };
  }

  it("versions creative drafts, approves canon, and reverts without deleting history", async () => {
    const { prisma } = await import("@/lib/db");
    const creative = await import("./creative");
    const { series } = await creativeFixture(`creative-${Date.now()}`);
    const first = await creative.saveCreativeRevision({
      seriesId: series.id,
      scope: "bible",
      targetId: series.id,
      staffId: "staff-a",
      payload: { premise: "First draft" },
    });
    const second = await creative.saveCreativeRevision({
      seriesId: series.id,
      scope: "bible",
      targetId: series.id,
      staffId: "staff-a",
      payload: { premise: "Second draft" },
    });
    assert.equal(first.version, 1);
    assert.equal(second.version, 2);
    assert.equal(second.status, "draft");
    assert.equal(second.canonState, "draft");
    const approved = await creative.approveCreativeRevision({ revisionId: second.id, staffId: "owner" });
    assert.equal(approved.status, "approved");
    assert.equal(approved.canonState, "canon");
    const reverted = await creative.revertCreativeRevision({ revisionId: first.id, staffId: "staff-a" });
    assert.equal(reverted.version, 3);
    assert.equal(reverted.status, "draft");
    assert.equal(reverted.source, "revert");
    const history = await prisma.animCreativeRevision.count({ where: { seriesId: series.id, scope: "bible" } });
    assert.equal(history, 3);
    const stillApproved = await prisma.animCreativeRevision.findUnique({ where: { id: second.id } });
    assert.equal(stillApproved?.status, "approved");
  });

  it("assigns distinct creative versions when drafts are saved together", async () => {
    const creative = await import("./creative");
    const { series } = await creativeFixture(`creative-race-${Date.now()}`);
    const saved = await Promise.all([
      creative.saveCreativeRevision({
        seriesId: series.id,
        scope: "bible",
        targetId: series.id,
        staffId: "staff-a",
        payload: { premise: "A" },
      }),
      creative.saveCreativeRevision({
        seriesId: series.id,
        scope: "bible",
        targetId: series.id,
        staffId: "staff-b",
        payload: { premise: "B" },
      }),
    ]);
    assert.deepEqual(saved.map((row) => row.version).sort(), [1, 2]);
  });

  it("imports creative drafts without renaming characters or titles", async () => {
    const { prisma } = await import("@/lib/db");
    const creative = await import("./creative");
    const { series, episode } = await creativeFixture(`creative-import-${Date.now()}`);
    const pack = JSON.stringify({
      schemaVersion: 1,
      seriesSlug: series.slug,
      bible: { premise: "Synthetic premise", canonNotes: "Oliver is mentioned for mapping review" },
      episodeTitles: [{ number: 1, titleEn: "Should not apply" }],
      characterNames: [{ key: "oliver", nameEn: "Oliver" }],
      episodes: [{
        seasonNumber: 1,
        episodeNumber: 1,
        script: {
          notes: "Synthetic script",
          scenes: [{ title: "Opening", action: "Lights dim", shots: [{ speaker: "oliver", dialogueVi: "Xin chào", subtitleEn: "Hello", cueStartMs: 0, cueEndMs: 800 }] }],
        },
      }],
    });
    const preview = await creative.previewCreativeImport(series.id, pack);
    assert.equal(preview.alreadyApplied, false);
    assert.ok(preview.conflicts.some((item) => item.code === "titles_preserved"));
    assert.ok(preview.conflicts.some((item) => item.code === "names_preserved"));
    assert.ok(preview.conflicts.some((item) => item.code === "oliver_mapped_to_cookie"));
    const plannedScript = preview.planned.find((item) => item.scope === "episode_script");
    const mapped = plannedScript?.payload as { scenes: Array<{ shots: Array<{ speaker: string }> }> };
    assert.equal(mapped.scenes[0]?.shots[0]?.speaker, "cookie");
    assert.equal(await prisma.animCreativeRevision.count({ where: { seriesId: series.id } }), 0);

    await assert.rejects(() => creative.applyCreativeImport({
      seriesId: series.id,
      raw: pack,
      confirmation: "no",
      staffId: "owner",
    }));

    const applied = await creative.applyCreativeImport({
      seriesId: series.id,
      raw: pack,
      confirmation: creative.CREATIVE_IMPORT_CONFIRMATION,
      staffId: "owner",
    });
    const again = await creative.applyCreativeImport({
      seriesId: series.id,
      raw: pack,
      confirmation: creative.CREATIVE_IMPORT_CONFIRMATION,
      staffId: "owner",
    });
    assert.equal(again.id, applied.id);
    const character = await prisma.animCharacter.findFirst({ where: { seriesId: series.id, key: "cookie" } });
    assert.equal(character?.nameEn, "Cookie");
    const oliverRow = await prisma.animCharacter.findFirst({ where: { seriesId: series.id, key: "oliver" } });
    assert.equal(oliverRow, null);
    const unchanged = await prisma.animEpisode.findUnique({ where: { id: episode.id } });
    assert.equal(unchanged?.titleEn, "Episode 1");
    const drafts = await prisma.animCreativeRevision.findMany({ where: { importId: applied.id } });
    assert.ok(drafts.length >= 2);
    assert.ok(drafts.every((row) => row.status === "draft" && row.canonState === "draft"));
    await creative.approveCreativeRevision({ revisionId: drafts[0].id, staffId: "owner" });
    await assert.rejects(() => creative.rollbackCreativeImport({ importId: applied.id, staffId: "owner" }));
  });

  it("rolls back an unapproved creative import and can apply the same package again", async () => {
    const { prisma } = await import("@/lib/db");
    const creative = await import("./creative");
    const { series } = await creativeFixture(`creative-rollback-${Date.now()}`);
    const pack = JSON.stringify({
      schemaVersion: 1,
      seriesSlug: series.slug,
      bible: { premise: "Rollback draft" },
    });
    const applied = await creative.applyCreativeImport({
      seriesId: series.id,
      raw: pack,
      confirmation: creative.CREATIVE_IMPORT_CONFIRMATION,
      staffId: "owner",
    });
    await creative.rollbackCreativeImport({ importId: applied.id, staffId: "owner" });
    const superseded = await prisma.animCreativeRevision.findMany({ where: { importId: applied.id } });
    assert.ok(superseded.every((row) => row.status === "superseded"));
    const again = await creative.applyCreativeImport({
      seriesId: series.id,
      raw: pack,
      confirmation: creative.CREATIVE_IMPORT_CONFIRMATION,
      staffId: "owner",
    });
    assert.equal(again.id, applied.id);
    assert.equal(again.status, "applied");
    const latest = await prisma.animCreativeRevision.findFirst({
      where: { seriesId: series.id, scope: "bible" },
      orderBy: { version: "desc" },
    });
    assert.equal(latest?.status, "draft");
    const exported = await creative.exportCreativePackage(series.id);
    assert.equal(exported.schemaVersion, 1);
    assert.equal(exported.seriesSlug, series.slug);
    assert.equal((exported.bible as { premise?: string } | undefined)?.premise, "Rollback draft");
  });

  it("rejects a creative import for a mismatched series or a missing episode", async () => {
    const creative = await import("./creative");
    const { series } = await creativeFixture(`creative-reject-${Date.now()}`);
    await assert.rejects(() => creative.applyCreativeImport({
      seriesId: series.id,
      raw: JSON.stringify({ schemaVersion: 1, seriesSlug: "other-series", bible: { premise: "No" } }),
      confirmation: creative.CREATIVE_IMPORT_CONFIRMATION,
      staffId: "owner",
    }));
    await assert.rejects(() => creative.applyCreativeImport({
      seriesId: series.id,
      raw: JSON.stringify({
        schemaVersion: 1,
        seriesSlug: series.slug,
        episodes: [{ seasonNumber: 1, episodeNumber: 9, script: { scenes: [] } }],
      }),
      confirmation: creative.CREATIVE_IMPORT_CONFIRMATION,
      staffId: "owner",
    }));
  });

  it("prepares the pilot working draft without dialogue and without approval", async () => {
    const { prisma } = await import("@/lib/db");
    const creative = await import("./creative");
    const { seedIvorySeries } = await import("./seed-ivory");
    await seedIvorySeries();
    const series = await prisma.animSeries.findUniqueOrThrow({
      where: { slug: "ivory" },
      include: { seasons: { include: { episodes: true } }, characters: true },
    });
    const episode = series.seasons[0]?.episodes.find((row) => row.number === 1);
    assert.ok(episode);
    const existing = await prisma.animCreativeRevision.findFirst({
      where: { scope: "episode_script", targetId: episode.id },
    });
    const draft = existing ?? await creative.preparePilotWorkingDraft({ episodeId: episode.id, staffId: "staff-a" });
    assert.equal(draft.status, "draft");
    assert.equal(draft.canonState, "draft");
    const script = creative.parseScript(JSON.parse(draft.payload));
    assert.equal(script.scenes.length, 6);
    assert.ok(script.scenes.every((scene) => scene.shots.every((shot) => shot.dialogueVi === "")));
    assert.equal(series.characters.find((row) => row.key === "cookie")?.nameEn, "Cookie");
    await assert.rejects(() => creative.createTimelineDraftFromApprovedScript({ episodeId: episode.id, staffId: "staff-a" }));
  });

  it("maps a synthetic handoff without applying candidate approval", async () => {
    const creative = await import("./creative");
    const { series } = await creativeFixture(`handoff-${Date.now()}`);
    const preview = await creative.previewCreativeImport(series.id, JSON.stringify({
      schema: "ivory-handoff-v2",
      characters: [{
        id_hint: "oliver",
        name: "Cookie",
        gender: "male",
        private_inspiration: "staff-note-a",
        species: "olive tree",
        voice_direction: "calm",
        aliases: ["Oliver"],
      }],
      assets: [{ path: "visual_candidates/board.png", sha256: "b".repeat(64), status: "candidate", type: "multi_character_reference_board" }],
      fictional_relationship_status: "proposed",
      voice_status: "direction_only",
      legacy_status: "superseded_reference",
    }));
    assert.equal(preview.plannedCount, 1);
    assert.equal(preview.conflicts.some((item) => item.code === "candidate_unapproved"), true);
    assert.equal(preview.conflicts.some((item) => item.code === "relationships_proposed"), true);
    assert.equal(preview.conflicts.some((item) => item.code === "oliver_mapped_to_cookie"), true);
    const bible = preview.planned[0]?.payload as { characters: Array<{ key: string }>; relationships: unknown[] };
    assert.equal(bible.characters[0]?.key, "cookie");
    assert.equal(bible.relationships.length, 0);
  });

  it("runs mock media, voice takes, and candidate references without paid calls", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const media = await import("./media-generation");
    const voices = await import("./voices");
    const library = await import("./continuity-library");
    const fal = await import("./providers/fal");
    const previous = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: {
        enabled: true,
        episodeLimitMicros: BigInt(5000000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
        shotLimitMicros: BigInt(2000000),
        paidMediaEnabled: false,
        paidVoiceEnabled: false,
        paidLipSyncEnabled: false,
      },
    });
    try {
      const { series, episode } = await creativeFixture(`media-${Date.now()}`);
      await prisma.animCharacter.createMany({
        data: ["ivory", "rosie", "mochi", "romeo"].map((key) => ({
          seriesId: series.id,
          key,
          nameEn: key,
          nameVi: key,
          nameRu: key,
          nameKo: key,
          nameZh: key,
        })),
      });
      const png = await sharp({
        create: { width: 32, height: 32, channels: 3, background: { r: 194, g: 71, b: 18 } },
      }).png().toBuffer();
      const reference = await storeUploadedAsset({
        seriesId: series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      await prisma.animAsset.update({ where: { id: reference.id }, data: { approved: true } });
      const created = await media.createMediaGeneration({
        seriesId: series.id,
        episodeId: episode.id,
        shotKey: "s1",
        modelId: "mock-video",
        prompt: "Synthetic turn",
        referenceAssetId: reference.id,
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `media-${Date.now()}-one`,
        staffId: "staff-a",
      });
      assert.ok(created);
      assert.equal(created.status, "draft");
      const approved = await media.approveMediaGeneration({ requestId: created.id, staffId: "owner" });
      assert.equal(approved.status, "queued");
      const done = await media.runMockMediaGeneration(created.id);
      assert.equal(done.status, "succeeded");
      const output = await prisma.animAsset.findUniqueOrThrow({ where: { id: done.outputAssetId || "" } });
      assert.equal(output.approved, false);
      assert.equal(output.visibility, "private");
      assert.equal(done.actualCostMicros, created.estimatedCostMicros);

      const failing = await media.createMediaGeneration({
        seriesId: series.id,
        episodeId: episode.id,
        shotKey: "s2",
        modelId: "mock-image",
        prompt: "Synthetic still",
        durationSec: 0,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `media-${Date.now()}-fail`,
        staffId: "staff-a",
      });
      assert.ok(failing);
      await media.approveMediaGeneration({ requestId: failing.id, staffId: "owner" });
      const failed = await media.runMockMediaGeneration(failing.id, { fail: true });
      assert.equal(failed.status, "failed");
      const retried = await media.retryMediaGeneration({
        requestId: failing.id,
        staffId: "staff-a",
        idempotencyKey: `media-${Date.now()}-retry`,
      });
      assert.equal(retried?.retryCount, 1);

      const paid = await media.createMediaGeneration({
        seriesId: series.id,
        episodeId: episode.id,
        shotKey: "s3",
        modelId: "wan-3.0-image-to-video",
        prompt: "Synthetic paid",
        referenceAssetId: reference.id,
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `media-${Date.now()}-paid`,
        staffId: "staff-a",
        paid: true,
      });
      assert.ok(paid);
      const pending = await media.approveMediaGeneration({ requestId: paid.id, staffId: "owner" });
      assert.equal(pending.status, "approved_pending_activation");
      await assert.rejects(() => fal.submitFalMedia({
        modelId: "wan-3.0-image-to-video",
        prompt: "Synthetic paid",
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
      }));

      const profiles = await voices.ensureVoiceProfiles(series.id);
      assert.equal(profiles.length, 5);
      assert.equal(profiles.filter((row) => row.gender === "female").length, 3);
      assert.equal(profiles.filter((row) => row.gender === "male").length, 2);
      assert.equal(profiles.every((row) => row.cloningAllowed === false), true);
      await assert.rejects(() => voices.createVoiceTake({
        seriesId: series.id,
        episodeId: episode.id,
        characterKey: "mochi",
        emotion: "playful",
        dialogueVi: "Xin chao",
        subtitleEn: "Hello",
        startMs: 0,
        endMs: 1500,
        staffId: "staff-a",
        cloneVoice: true,
      }));
      const take = await voices.createVoiceTake({
        seriesId: series.id,
        episodeId: episode.id,
        characterKey: "mochi",
        emotion: "playful",
        dialogueVi: "Xin chao",
        subtitleEn: "Hello",
        startMs: 0,
        endMs: 1500,
        staffId: "staff-a",
      });
      assert.equal(take.languageReview, "pending");
      assert.equal(take.profileVersion, 1);
      const synced = await voices.requestLipSync(take.id);
      assert.equal(synced.lipSyncStatus, "mocked");
      const approvedTake = await voices.approveVoiceLanguage({ takeId: take.id, staffId: "owner" });
      assert.equal(approvedTake.languageReview, "approved");
      assert.equal(approvedTake.status, "language_reviewed");
      assert.equal(approvedTake.productionApproved, false);
      await assert.rejects(() => voices.approveProductionVoice({ takeId: take.id, staffId: "owner" }));

      const candidate = await library.registerCharacterReference({
        seriesId: series.id,
        assetId: reference.id,
        characterKey: "mochi",
        origin: "candidate",
        view: "hero",
        staffId: "staff-a",
      });
      assert.equal(candidate.status, "candidate");
      await library.assignShotCast({
        seriesId: series.id,
        episodeId: episode.id,
        shotKey: "s1",
        characterKey: "mochi",
        referenceId: candidate.id,
        costume: "orange bow",
      });
      const before = await library.checkShotContinuity(episode.id, "s1");
      assert.equal(before.findings.some((item) => item.code === "missing_approved_reference"), true);
      assert.equal(before.findings.some((item) => item.code === "unapproved_reference"), true);
      const selected = await library.decideCharacterReference({
        referenceId: candidate.id,
        staffId: "owner",
        approve: true,
      });
      assert.equal(selected.status, "approved");
      const selectedAsset = await prisma.animAsset.findUniqueOrThrow({ where: { id: reference.id } });
      assert.equal(selectedAsset.approved, true);
      const after = await library.checkShotContinuity(episode.id, "s1");
      assert.equal(after.findings.some((item) => item.code === "unapproved_reference"), false);
      const review = await library.recordVisualReview({
        seriesId: series.id,
        episodeId: episode.id,
        shotKey: "s1",
        generatedAssetId: done.outputAssetId || "",
        referenceId: candidate.id,
        accept: false,
        reason: "Needs another pass",
        staffId: "owner",
      });
      assert.equal(review.status, "rejected");
      assert.equal(review.retryCount, 1);
    } finally {
      await prisma.animStudioSetting.update({
        where: { id: "default" },
        data: {
          episodeLimitMicros: previous.episodeLimitMicros,
          dayLimitMicros: previous.dayLimitMicros,
          monthLimitMicros: previous.monthLimitMicros,
        },
      });
    }
  });

  it("rejects cross-series access, mock production voice, and shared reference approval races", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const media = await import("./media-generation");
    const voices = await import("./voices");
    const library = await import("./continuity-library");
    const { planPrivateImageImport } = await import("./private-import");
    const previous = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: {
        enabled: true,
        episodeLimitMicros: BigInt(5000000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
        shotLimitMicros: BigInt(2000000),
        paidMediaEnabled: false,
      },
    });
    try {
      const first = await creativeFixture(`safe-a-${Date.now()}`);
      const second = await creativeFixture(`safe-b-${Date.now()}`);
      await prisma.animSeries.update({ where: { id: first.series.id }, data: { cityScope: "dalat" } });
      await prisma.animCharacter.create({
        data: {
          seriesId: first.series.id,
          key: "mochi",
          nameEn: "Mochi",
          nameVi: "Mochi",
          nameRu: "Mochi",
          nameKo: "Mochi",
          nameZh: "Mochi",
        },
      });
      const png = await sharp({
        create: { width: 24, height: 24, channels: 3, background: { r: 194, g: 71, b: 18 } },
      }).png().toBuffer();
      const foreign = await storeUploadedAsset({
        seriesId: second.series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      await prisma.animAsset.update({ where: { id: foreign.id }, data: { approved: true } });
      await assert.rejects(() => media.createMediaGeneration({
        seriesId: first.series.id,
        episodeId: first.episode.id,
        shotKey: "s1",
        modelId: "mock-video",
        prompt: "Synthetic turn",
        referenceAssetId: foreign.id,
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `safe-${Date.now()}-foreign`,
        staffId: "staff-a",
        staff: { cityScope: "dalat" },
      }));
      await assert.rejects(() => media.createMediaGeneration({
        seriesId: first.series.id,
        episodeId: second.episode.id,
        shotKey: "s1",
        modelId: "mock-image",
        prompt: "Synthetic still",
        durationSec: 0,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `safe-${Date.now()}-episode`,
        staffId: "staff-a",
      }));
      await assert.rejects(() => voices.ensureVoiceProfiles(first.series.id, { cityScope: "danang" }));

      const local = await storeUploadedAsset({
        seriesId: first.series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      const created = await media.createMediaGeneration({
        seriesId: first.series.id,
        episodeId: first.episode.id,
        shotKey: "draft",
        modelId: "mock-image",
        prompt: "Synthetic still",
        durationSec: 0,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `safe-${Date.now()}-draft`,
        staffId: "staff-a",
        staff: { cityScope: "dalat" },
      });
      assert.ok(created);
      await assert.rejects(() => media.approveMediaGeneration({
        requestId: created.id,
        staffId: "owner",
        seriesId: second.series.id,
        staff: { cityScope: "both" },
      }));

      await voices.ensureVoiceProfiles(first.series.id, { cityScope: "dalat" });
      const take = await voices.createVoiceTake({
        seriesId: first.series.id,
        episodeId: first.episode.id,
        characterKey: "mochi",
        emotion: "playful",
        dialogueVi: "Xin chao",
        subtitleEn: "Hello",
        startMs: 0,
        endMs: 1200,
        staffId: "staff-a",
      });
      assert.equal(take.audioKind, "mock_silent");
      const reviewed = await voices.approveVoiceLanguage({ takeId: take.id, staffId: "owner", seriesId: first.series.id });
      assert.equal(reviewed.status, "language_reviewed");
      assert.equal(reviewed.productionApproved, false);
      await assert.rejects(() => voices.approveProductionVoice({ takeId: take.id, staffId: "owner" }));
      const voiceAsset = await prisma.animAsset.findUniqueOrThrow({ where: { id: take.audioAssetId || "" } });
      assert.equal(voiceAsset.approved, false);
      await assert.rejects(() => voices.assertProductionVoiceAsset(voiceAsset.id));

      const board = await storeUploadedAsset({
        seriesId: first.series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      const left = await library.registerCharacterReference({
        seriesId: first.series.id,
        assetId: board.id,
        characterKey: "mochi",
        origin: "candidate",
        view: "hero",
        staffId: "staff-a",
      });
      const right = await library.registerCharacterReference({
        seriesId: first.series.id,
        assetId: board.id,
        characterKey: "mochi",
        origin: "candidate",
        view: "hero",
        staffId: "staff-a",
      });
      const raced = await Promise.allSettled([
        library.decideCharacterReference({ referenceId: left.id, staffId: "owner", approve: true, seriesId: first.series.id }),
        library.decideCharacterReference({ referenceId: right.id, staffId: "owner", approve: true, seriesId: first.series.id }),
      ]);
      assert.equal(raced.filter((row) => row.status === "fulfilled").length >= 1, true);
      const approvedRefs = await prisma.animCharacterReference.findMany({
        where: { seriesId: first.series.id, characterKey: "mochi", view: "hero", status: "approved" },
      });
      assert.equal(approvedRefs.length, 1);
      const boardAsset = await prisma.animAsset.findUniqueOrThrow({ where: { id: board.id } });
      assert.equal(boardAsset.approved, false);
      await library.registerCharacterReference({
        seriesId: first.series.id,
        assetId: board.id,
        characterKey: "cookie",
        origin: "candidate",
        view: "board",
        staffId: "staff-a",
      });
      await assert.rejects(() => media.approveAssetForMedia({
        seriesId: first.series.id,
        assetId: board.id,
        staffId: "owner",
      }));
      await assert.rejects(() => library.assignShotCast({
        seriesId: first.series.id,
        episodeId: second.episode.id,
        shotKey: "s1",
        characterKey: "mochi",
      }));
      await assert.rejects(() => library.recordVisualReview({
        seriesId: first.series.id,
        episodeId: first.episode.id,
        shotKey: "s1",
        generatedAssetId: foreign.id,
        accept: false,
        staffId: "owner",
      }));

      await prisma.animAsset.update({ where: { id: local.id }, data: { approved: true } });
      const paid = await media.createMediaGeneration({
        seriesId: first.series.id,
        episodeId: first.episode.id,
        shotKey: "paid",
        modelId: "wan-3.0-image-to-video",
        prompt: "Synthetic paid",
        referenceAssetId: local.id,
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
        idempotencyKey: `safe-${Date.now()}-paid`,
        staffId: "staff-a",
        paid: true,
      });
      assert.ok(paid);
      const pending = await media.approveMediaGeneration({ requestId: paid.id, staffId: "owner" });
      assert.equal(pending.status, "approved_pending_activation");
      await assert.rejects(() => media.activatePaidMediaGeneration(paid.id));
      const still = await prisma.animMediaRequest.findUniqueOrThrow({ where: { id: paid.id } });
      assert.equal(still.status, "approved_pending_activation");
      const job = await prisma.animJob.findUniqueOrThrow({ where: { id: paid.jobId } });
      assert.equal(job.providerJobId, null);

      const recorded = await media.recordMediaWebhook(JSON.stringify({
        eventId: `evt-${Date.now()}`,
        request_id: "missing-provider-job",
        status: "OK",
      }));
      assert.equal(recorded.correlated, false);
      assert.equal(recorded.paid, false);

      const { mkdtemp, writeFile } = await import("fs/promises");
      const { tmpdir } = await import("os");
      const path = await import("path");
      const packDir = await mkdtemp(path.join(tmpdir(), "sf-private-pack-"));
      await writeFile(path.join(packDir, "candidate.png"), png);
      const planned = await planPrivateImageImport(packDir);
      assert.equal(planned.imported, false);
      assert.equal(planned.approved, false);
      assert.equal(planned.items.length, 1);
      assert.equal(planned.items.every((item) => item.status === "candidate" && item.approved === false), true);
      await assert.rejects(() => planPrivateImageImport(process.cwd()));

      const images = await import("./private-image-import");
      const { createHash } = await import("crypto");
      const { mkdir, writeFile: writePackFile } = await import("fs/promises");
      for (const key of ["ivory", "rosie", "mochi", "romeo"]) {
        if (key === "mochi") continue;
        await prisma.animCharacter.create({
          data: {
            seriesId: first.series.id,
            key,
            nameEn: key,
            nameVi: key,
            nameRu: key,
            nameKo: key,
            nameZh: key,
          },
        });
      }
      const historyBefore = await prisma.animCharacter.findMany({
        where: { seriesId: first.series.id },
        orderBy: { key: "asc" },
      });
      const imagePackDir = await mkdtemp(path.join(tmpdir(), "sf-private-images-"));
      await mkdir(path.join(imagePackDir, "legacy_v1", "ivory"), { recursive: true });
      await mkdir(path.join(imagePackDir, "visual_candidates"), { recursive: true });
      const originalPng = await sharp({
        create: { width: 28, height: 28, channels: 3, background: { r: 20, g: 40, b: 60 } },
      }).png().toBuffer();
      const boardPng = await sharp({
        create: { width: 30, height: 30, channels: 3, background: { r: 80, g: 40, b: 20 } },
      }).png().toBuffer();
      await writePackFile(path.join(imagePackDir, "legacy_v1", "ivory", "design_sheet.png"), originalPng);
      await writePackFile(path.join(imagePackDir, "visual_candidates", "cast_board.png"), boardPng);
      const boardHash = createHash("sha256").update(boardPng).digest("hex");
      await writePackFile(path.join(imagePackDir, "manifest.json"), JSON.stringify({
        assets: [{ path: "visual_candidates/cast_board.png", sha256: boardHash }],
      }));
      await assert.rejects(() => images.importPrivateImageDirectory({
        seriesId: first.series.id,
        directory: imagePackDir,
        staffId: "owner",
        confirm: "nope",
      }));
      await assert.rejects(() => images.importPrivateImageDirectory({
        seriesId: first.series.id,
        directory: process.cwd(),
        staffId: "owner",
        confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      }));
      const imported = await images.importPrivateImageDirectory({
        seriesId: first.series.id,
        directory: imagePackDir,
        staffId: "owner",
        staff: { cityScope: "dalat" },
        confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      });
      assert.equal(imported.items.length, 2);
      assert.equal(imported.items.every((item) => item.status === "candidate"), true);
      const ivoryItem = imported.items.find((item) => item.characterKey === "ivory");
      const boardItem = imported.items.find((item) => item.origin === "candidate");
      assert.ok(ivoryItem);
      assert.equal(ivoryItem.origin, "original");
      assert.ok(boardItem);
      assert.equal(boardItem.characterKey, "");
      const storedAssets = await prisma.animAsset.findMany({
        where: { id: { in: imported.items.map((item) => item.assetId) } },
      });
      assert.equal(storedAssets.every((asset) => asset.approved === false && asset.visibility === "private"), true);
      const again = await images.importPrivateImageDirectory({
        seriesId: first.series.id,
        directory: imagePackDir,
        staffId: "owner",
        confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      });
      assert.equal(again.id, imported.id);
      await writePackFile(path.join(imagePackDir, "visual_candidates", "cast_board.png"), originalPng);
      await assert.rejects(() => images.importPrivateImageDirectory({
        seriesId: first.series.id,
        directory: imagePackDir,
        staffId: "owner",
        confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      }));
      await writePackFile(path.join(imagePackDir, "visual_candidates", "cast_board.png"), boardPng);
      await assert.rejects(() => images.assignImportedImageCharacter({
        itemId: boardItem.id,
        characterKey: "mochi",
        seriesId: second.series.id,
      }));
      const assigned = await images.assignImportedImageCharacter({
        itemId: boardItem.id,
        characterKey: "rosie",
        seriesId: first.series.id,
      });
      assert.equal(assigned.characterKey, "rosie");
      assert.equal(assigned.status, "candidate");
      const approved = await library.decideCharacterReference({
        referenceId: assigned.referenceId,
        staffId: "owner",
        approve: true,
        seriesId: first.series.id,
      });
      assert.equal(approved.status, "approved");
      const approvedAsset = await prisma.animAsset.findUniqueOrThrow({ where: { id: assigned.assetId } });
      assert.equal(approvedAsset.approved, false);
      const historyAfter = await prisma.animCharacter.findMany({
        where: { seriesId: first.series.id },
        orderBy: { key: "asc" },
      });
      assert.deepEqual(
        historyAfter.map((row) => [row.id, row.key, row.nameEn, row.updatedAt.toISOString()]),
        historyBefore.map((row) => [row.id, row.key, row.nameEn, row.updatedAt.toISOString()]),
      );
      await assert.rejects(() => images.importPrivateCharacterImages({
        seriesId: first.series.id,
        staffId: "owner",
        confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
        sources: [{ relativePath: "legacy_v1/ivory/other.png", bytes: originalPng, expectedSha256: "00" }],
      }));
    } finally {
      await prisma.animStudioSetting.update({
        where: { id: "default" },
        data: {
          episodeLimitMicros: previous.episodeLimitMicros,
          dayLimitMicros: previous.dayLimitMicros,
          monthLimitMicros: previous.monthLimitMicros,
        },
      });
    }
  });

  it("runs mock episode production through approval gates without paid calls", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const creative = await import("./creative");
    const media = await import("./media-generation");
    const voices = await import("./voices");
    const timeline = await import("./timeline");
    const production = await import("./episode-production");
    const previous = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: {
        enabled: true,
        episodeLimitMicros: BigInt(5000000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
        shotLimitMicros: BigInt(2000000),
        paidGenerationEnabled: false,
        paidMediaEnabled: false,
      },
    });
    try {
      const { series, episode } = await creativeFixture(`prod-${Date.now()}`);
      const other = await creativeFixture(`prod-other-${Date.now()}`);
      await prisma.animCharacter.create({
        data: {
          seriesId: series.id,
          key: "ivory",
          nameEn: "Ivory",
          nameVi: "Ivory",
          nameRu: "Ivory",
          nameKo: "Ivory",
          nameZh: "Ivory",
        },
      });
      const started = await production.startEpisodeProduction({
        seriesId: series.id,
        episodeId: episode.id,
        staffId: "staff-a",
      });
      assert.equal(started.version, 1);
      const waitingScript = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(waitingScript.status, "awaiting_script");

      const script = await creative.saveCreativeRevision({
        seriesId: series.id,
        scope: "episode_script",
        targetId: episode.id,
        staffId: "staff-a",
        summary: "Synthetic episode script",
        payload: {
          notes: "Synthetic",
          scenes: [{
            title: "Garden",
            dramaticPurpose: "Meet",
            action: "Ivory walks",
            notes: "",
            shots: Array.from({ length: 8 }, (_, index) => ({
              camera: "medium",
              durationMs: 5000,
              emotion: "warm",
              speaker: "ivory",
              dialogueVi: index === 0 ? "Xin chao" : "",
              subtitleEn: index === 0 ? "Hello Ivory" : "",
              cueStartMs: 0,
              cueEndMs: index === 0 ? 1500 : 0,
              visualPrompt: `Garden shot ${index + 1}`,
              referenceAssetId: "",
              notes: "",
            })),
          }],
        },
      });
      await creative.approveCreativeRevision({ revisionId: script.id, staffId: "owner" });
      const waitingBoard = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(waitingBoard.status, "awaiting_storyboard");
      assert.equal(waitingBoard.version, 1);
      const boards = await creative.listCreativeRevisions(series.id, "storyboard", episode.id);
      assert.equal(boards.length, 1);
      assert.equal(boards[0]?.status, "draft");
      await creative.approveCreativeRevision({ revisionId: boards[0]!.id, staffId: "owner" });

      const waitingReference = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(waitingReference.status, "awaiting_reference");
      assert.equal(waitingReference.errorCode, "missing_approved_reference");

      const png = await sharp({
        create: { width: 32, height: 32, channels: 3, background: { r: 194, g: 71, b: 18 } },
      }).png().toBuffer();
      const reference = await storeUploadedAsset({
        seriesId: series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      await prisma.animAsset.update({ where: { id: reference.id }, data: { approved: true } });
      const library = await import("./continuity-library");
      const candidate = await library.registerCharacterReference({
        seriesId: series.id,
        assetId: reference.id,
        characterKey: "ivory",
        origin: "candidate",
        view: "hero",
        staffId: "staff-a",
      });
      await library.decideCharacterReference({
        referenceId: candidate.id,
        staffId: "owner",
        approve: true,
        seriesId: series.id,
      });

      const waitingShots = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(waitingShots.status, "awaiting_shot_approval");
      const shotPayload = JSON.parse(waitingShots.payload) as { shots: Array<{ requestId: string; status: string }>; simulation: boolean };
      assert.equal(shotPayload.simulation, true);
      assert.equal(shotPayload.shots.length, 8);
      assert.equal(shotPayload.shots.every((shot) => shot.status === "draft"), true);
      assert.equal(waitingShots.estimatedCostMicros > BigInt(0), true);
      await prisma.animMediaRequest.update({
        where: { id: shotPayload.shots[0]!.requestId },
        data: { status: "failed" },
      });
      await prisma.animEpisodeProduction.update({
        where: { id: started.id },
        data: {
          status: "failed",
          payload: JSON.stringify({
            ...shotPayload,
            shots: shotPayload.shots.map((shot, index) => index === 0 ? { ...shot, status: "failed" } : shot),
          }),
        },
      });
      const retried = await production.retryEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(retried.retryCount, 1);
      assert.equal(retried.status, "awaiting_shot_approval");
      const retriedPayload = JSON.parse(retried.payload) as { shots: Array<{ requestId: string; status: string }> };
      assert.notEqual(retriedPayload.shots[0]?.requestId, shotPayload.shots[0]?.requestId);
      shotPayload.shots = retriedPayload.shots;

      await prisma.animEpisodeProduction.update({
        where: { id: started.id },
        data: { leaseUntil: new Date(Date.now() + 60_000) },
      });
      await assert.rejects(() => production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      }));
      await prisma.animEpisodeProduction.update({
        where: { id: started.id },
        data: { leaseUntil: new Date(Date.now() - 1000) },
      });
      await assert.rejects(() => production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: other.series.id,
      }));

      for (const shot of shotPayload.shots) {
        await media.approveMediaGeneration({ requestId: shot.requestId, staffId: "owner", seriesId: series.id });
      }
      const waitingVoices = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(waitingVoices.status, "awaiting_voice_review");
      const voicePayload = JSON.parse(waitingVoices.payload) as { voices: Array<{ takeId: string }>; shots: Array<{ status: string }> };
      assert.equal(voicePayload.shots.every((shot) => shot.status === "succeeded"), true);
      assert.equal(voicePayload.voices.length, 1);
      assert.equal(waitingVoices.actualCostMicros > BigInt(0), true);
      const paidJobs = await prisma.animJob.count({ where: { episodeId: episode.id, paid: true } });
      assert.equal(paidJobs, 0);

      await voices.approveVoiceLanguage({ takeId: voicePayload.voices[0]!.takeId, staffId: "owner" });
      const waitingTimeline = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(waitingTimeline.status, "awaiting_timeline_approval");
      assert.ok(waitingTimeline.timelineId);
      const subtitlePayload = JSON.parse(waitingTimeline.payload) as { subtitles: Array<{ text: string }> };
      assert.equal(subtitlePayload.subtitles[0]?.text, "Hello Ivory");
      await timeline.approveTimelineRevision({ timelineId: waitingTimeline.timelineId, staffId: "owner" });

      const reviewed = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(reviewed.status, "qa_blocked");
      const qaPayload = JSON.parse(reviewed.payload) as { qa: string[] };
      assert.equal(qaPayload.qa.includes("mock_voice_not_production"), true);
      assert.equal(qaPayload.qa.includes("simulation_not_video"), true);
      const composed = await prisma.animAsset.count({
        where: { episodeId: episode.id, kind: "video", approved: true },
      });
      assert.equal(composed, 0);

      const resumed = await production.advanceEpisodeProduction({
        runId: started.id,
        staffId: "staff-a",
        seriesId: series.id,
      });
      assert.equal(resumed.id, started.id);
      assert.equal(resumed.version, 1);

      const next = await production.startEpisodeProduction({
        seriesId: series.id,
        episodeId: episode.id,
        staffId: "staff-a",
      });
      assert.equal(next.version, 2);
      const listed = await production.listEpisodeProductions(episode.id, series.id);
      assert.equal(listed[0]?.version, 2);

      const settings = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
      assert.equal(settings.paidGenerationEnabled, false);
      assert.equal(settings.paidMediaEnabled, false);
    } finally {
      await prisma.animStudioSetting.update({
        where: { id: "default" },
        data: {
          episodeLimitMicros: previous.episodeLimitMicros,
          dayLimitMicros: previous.dayLimitMicros,
          monthLimitMicros: previous.monthLimitMicros,
        },
      });
    }
  });

  it("prepares private provider delivery, verified cost, and ambiguous reconciliation", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const media = await import("./media-generation");
    const delivery = await import("./provider-assets");
    const previous = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
    const previousTransport = process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT;
    const previousOrigin = process.env.ANIMATION_PROVIDER_ASSET_ORIGIN;
    const previousSecret = process.env.ANIMATION_PROVIDER_ASSET_SECRET;
    await prisma.animStudioSetting.update({
      where: { id: "default" },
      data: {
        enabled: true,
        episodeLimitMicros: BigInt(5000000),
        dayLimitMicros: BigInt(20000000),
        monthLimitMicros: BigInt(100000000),
        shotLimitMicros: BigInt(2000000),
        paidGenerationEnabled: false,
        paidMediaEnabled: false,
      },
    });
    process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = "yes";
    process.env.ANIMATION_PROVIDER_ASSET_ORIGIN = "https://assets.example.test";
    process.env.ANIMATION_PROVIDER_ASSET_SECRET = "as10c-test-secret";
    try {
      const { series, episode } = await creativeFixture(`fal-${Date.now()}`);
      const png = await sharp({
        create: { width: 32, height: 32, channels: 3, background: { r: 194, g: 71, b: 18 } },
      }).png().toBuffer();
      const reference = await storeUploadedAsset({
        seriesId: series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      await prisma.animAsset.update({ where: { id: reference.id }, data: { approved: true } });

      async function approvedPaid(shotKey: string) {
        const created = await media.createMediaGeneration({
          seriesId: series.id,
          episodeId: episode.id,
          shotKey,
          modelId: "wan-3.0-image-to-video",
          prompt: "Synthetic paid",
          referenceAssetId: reference.id,
          durationSec: 5,
          aspectRatio: "9:16",
          resolution: "720p",
          idempotencyKey: `fal-${Date.now()}-${shotKey}`,
          staffId: "staff-a",
          paid: true,
        });
        assert.ok(created);
        const pending = await media.approveMediaGeneration({ requestId: created.id, staffId: "owner" });
        assert.equal(pending.status, "approved_pending_activation");
        return pending;
      }

      const seen: string[] = [];
      const transport = {
        submit: async (input: { imageUrl?: string }) => {
          seen.push(input.imageUrl || "");
          return { requestId: `prov-${seen.length}-${Date.now()}` };
        },
        download: async () => ({ bytes: png, mimeType: "image/png" }),
        result: async (providerJobId: string) => ({
          requestId: providerJobId,
          resultUrl: "https://cdn.example.test/result.png",
          costMicros: BigInt(10),
        }),
        lookup: async () => ({ outcome: "unknown" as const }),
      };

      const blocked = await approvedPaid("blocked");
      await assert.rejects(() => media.activatePaidMediaGeneration(blocked.id));

      const ready = await approvedPaid("ready");
      const activated = await media.activatePaidMediaGeneration(ready.id, { transport });
      assert.equal(activated.status, "submitted");
      assert.equal(seen.length, 1);
      assert.equal(seen[0]?.startsWith("https://assets.example.test/api/animation/provider-assets/"), true);
      assert.equal(seen[0]?.includes("private-asset:"), false);
      const token = seen[0]!.split("/api/animation/provider-assets/")[1] || "";
      const served = await delivery.readProviderAssetDelivery(token);
      assert.equal(served.mimeType, "image/png");
      assert.equal(served.bytes.equals(png), true);

      const job = await prisma.animJob.findUniqueOrThrow({ where: { id: ready.jobId } });
      const finished = await media.finalizePaidMediaGeneration({
        requestId: ready.id,
        resultUrl: "https://evil.example.test/ignored.png",
        actualCostMicros: BigInt(1),
        transport: {
          ...transport,
          result: async (providerJobId: string) => ({
            requestId: providerJobId,
            resultUrl: "https://cdn.example.test/result.png",
            costMicros: ready.estimatedCostMicros,
          }),
        },
      });
      assert.equal(finished.status, "succeeded");
      assert.equal(finished.actualCostMicros, ready.estimatedCostMicros);
      assert.equal(finished.billedCostMicros, ready.estimatedCostMicros);
      const reservation = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: job.id } });
      assert.equal(reservation.status, "captured");
      assert.equal(reservation.capturedMicros, ready.estimatedCostMicros);
      await assert.rejects(() => delivery.readProviderAssetDelivery(token));
      const again = await media.finalizePaidMediaGeneration({ requestId: ready.id, transport });
      assert.equal(again.outputAssetId, finished.outputAssetId);

      const concurrent = await approvedPaid("concurrent");
      await media.activatePaidMediaGeneration(concurrent.id, { transport });
      const settled = await Promise.allSettled([
        media.finalizePaidMediaGeneration({ requestId: concurrent.id, transport }),
        media.finalizePaidMediaGeneration({ requestId: concurrent.id, transport }),
      ]);
      assert.equal(settled.filter((item) => item.status === "fulfilled").length >= 1, true);
      const concurrentRow = await prisma.animMediaRequest.findUniqueOrThrow({ where: { id: concurrent.id } });
      assert.equal(concurrentRow.status, "succeeded");
      assert.equal(await prisma.animAsset.count({ where: { id: concurrentRow.outputAssetId || "" } }), 1);

      const ambiguous = await approvedPaid("ambiguous");
      await assert.rejects(() => media.activatePaidMediaGeneration(ambiguous.id, {
        transport: {
          ...transport,
          submit: async () => {
            throw new Error("submit timeout");
          },
        },
      }));
      const held = await prisma.animMediaRequest.findUniqueOrThrow({ where: { id: ambiguous.id } });
      assert.equal(held.status, "ambiguous");
      const heldJob = await prisma.animJob.findUniqueOrThrow({ where: { id: ambiguous.jobId } });
      const heldReservation = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: heldJob.id } });
      assert.equal(heldReservation.status, "held");
      const pendingLookup = await media.reconcilePaidMediaGeneration(ambiguous.id, { transport });
      assert.equal(pendingLookup.status, "ambiguous");
      assert.equal(pendingLookup.errorCode, "reconcile_pending");
      const stillHeld = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: heldJob.id } });
      assert.equal(stillHeld.status, "held");
      const recovered = await media.reconcilePaidMediaGeneration(ambiguous.id, {
        transport: {
          ...transport,
          lookup: async () => ({ outcome: "found" as const, requestId: "prov-recovered" }),
        },
      });
      assert.equal(recovered.status, "submitted");
      const recoveredJob = await prisma.animJob.findUniqueOrThrow({ where: { id: ambiguous.jobId } });
      assert.equal(recoveredJob.providerJobId, "prov-recovered");

      const absent = await approvedPaid("absent");
      await assert.rejects(() => media.activatePaidMediaGeneration(absent.id, {
        transport: {
          ...transport,
          submit: async () => {
            throw new Error("submit timeout");
          },
        },
      }));
      const failed = await media.reconcilePaidMediaGeneration(absent.id, {
        transport: { ...transport, lookup: async () => ({ outcome: "absent" as const }) },
      });
      assert.equal(failed.status, "failed");
      const absentJob = await prisma.animJob.findUniqueOrThrow({ where: { id: absent.jobId } });
      const released = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: absentJob.id } });
      assert.equal(released.status, "released");

      const overrunRequest = await approvedPaid("overrun");
      await media.activatePaidMediaGeneration(overrunRequest.id, { transport });
      const overrunCost = overrunRequest.estimatedCostMicros + BigInt(25);
      const overrun = await media.finalizePaidMediaGeneration({
        requestId: overrunRequest.id,
        transport: {
          ...transport,
          result: async (providerJobId: string) => ({
            requestId: providerJobId,
            resultUrl: "https://cdn.example.test/result.png",
            costMicros: overrunCost,
          }),
        },
      });
      assert.equal(overrun.errorCode, "cost_overrun");
      assert.equal(overrun.billedCostMicros, overrunCost);
      const overrunJob = await prisma.animJob.findUniqueOrThrow({ where: { id: overrunRequest.jobId } });
      const overrunHold = await prisma.animBudgetReservation.findUniqueOrThrow({ where: { jobId: overrunJob.id } });
      assert.equal(overrunHold.capturedMicros, overrunCost);
      await assert.rejects(() => approvedPaid("after-overrun"), (error: unknown) => (
        error instanceof Error && "code" in error && (error as { code?: string }).code === "cost_overrun_blocked"
      ));
      assert.equal(await prisma.animApproval.count({
        where: { kind: "cost_overrun", status: "pending", targetId: overrunRequest.id },
      }), 1);

      const eventId = `evt-fal-${Date.now()}`;
      const firstEvent = await media.recordMediaWebhook(JSON.stringify({ eventId, request_id: "prov-recovered", status: "OK" }));
      assert.equal(firstEvent.duplicate, false);
      const sameEvent = await media.recordMediaWebhook(JSON.stringify({ eventId, request_id: "prov-recovered", status: "OK" }));
      assert.equal(sameEvent.duplicate, true);
      await assert.rejects(() => media.recordMediaWebhook(JSON.stringify({ eventId, request_id: "prov-recovered", status: "ERROR" })));

      const settings = await prisma.animStudioSetting.findUniqueOrThrow({ where: { id: "default" } });
      assert.equal(settings.paidGenerationEnabled, false);
      assert.equal(settings.paidMediaEnabled, false);
    } finally {
      process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = previousTransport;
      process.env.ANIMATION_PROVIDER_ASSET_ORIGIN = previousOrigin;
      process.env.ANIMATION_PROVIDER_ASSET_SECRET = previousSecret;
      await prisma.animStudioSetting.update({
        where: { id: "default" },
        data: {
          episodeLimitMicros: previous.episodeLimitMicros,
          dayLimitMicros: previous.dayLimitMicros,
          monthLimitMicros: previous.monthLimitMicros,
        },
      });
    }
  });
});
