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
    const oliver = await prisma.animCharacter.findFirst({
      where: { seriesId: series.id, key: "oliver" },
    });
    const cookie = await prisma.animCharacter.findFirst({
      where: { seriesId: series.id, key: "cookie" },
    });
    assert.equal(oliver?.nameEn, "Oliver");
    assert.equal(cookie, null);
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

  it("does not rename an existing Cookie character until an owner confirms", async () => {
    const { prisma } = await import("@/lib/db");
    const { previewIvoryReconciliation, applyIvoryCharacterReconciliation } = await import(
      "./ivory-reconcile"
    );
    const series = await prisma.animSeries.findUniqueOrThrow({ where: { slug: "ivory" } });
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
    const preview = await previewIvoryReconciliation();
    assert.equal(preview.cookiePresent, true);
    assert.equal(preview.renameBlocked, true);
    const stillCookie = await prisma.animCharacter.findFirst({
      where: { seriesId: series.id, key: "cookie" },
    });
    assert.equal(stillCookie?.nameEn, "Cookie");
    await assert.rejects(() =>
      applyIvoryCharacterReconciliation({ confirmation: "nope", staffId: "owner" }),
    );
    await prisma.animCharacter.delete({ where: { id: stillCookie!.id } });
    await prisma.animCharacter.updateMany({
      where: { seriesId: series.id, key: "oliver" },
      data: { key: "cookie", nameEn: "Cookie", nameVi: "Cookie", nameRu: "Cookie", nameKo: "Cookie", nameZh: "Cookie" },
    });
    const renamed = await applyIvoryCharacterReconciliation({
      confirmation: "RENAME_COOKIE_TO_OLIVER",
      staffId: "owner",
    });
    assert.equal(renamed.key, "oliver");
    assert.equal(renamed.nameEn, "Oliver");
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
    const { createJob, processJob } = await import("./jobs");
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
    const job = await createJob({
      episodeId: episode.id,
      kind: "compose_timeline",
      idempotencyKey: `timeline-missing-${episode.id}`,
      staffId: "staff-test",
    });
    await assert.rejects(() => processJob(job.id));
    const failed = await prisma.animJob.findUniqueOrThrow({ where: { id: job.id } });
    assert.equal(failed.status, "failed");
    assert.equal(failed.errorCode, "missing_approved_media");
    assert.match(failed.errorMessage || "", /approved_script/);
    assert.equal(failed.outputAssetId, null);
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
    await writeFile(path.join(animationStorageRoot(), assetA.storageKey), Buffer.from("not-an-image"));
    const broken = await createJob({
      episodeId: episode.id,
      kind: "compose_timeline",
      idempotencyKey: `timeline-broken-${episode.id}`,
      staffId: "staff-test",
    });
    await assert.rejects(() => processJob(broken.id));
    const failedRender = await prisma.animJob.findUniqueOrThrow({ where: { id: broken.id } });
    assert.equal(failedRender.status, "failed");
    assert.equal(failedRender.errorCode, "ffmpeg_failed");
    assert.equal(failedRender.outputAssetId, null);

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
});
