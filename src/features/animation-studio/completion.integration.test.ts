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

describe("animation studio completion", { skip: !testUrl }, () => {
  before(async () => {
    process.env.DATABASE_URL = testUrl;
    process.env.DIRECT_URL = testUrl;
    process.env.ANIMATION_STUDIO_STORAGE_DIR = await mkdtemp(path.join(tmpdir(), "sf-anim-complete-"));
    const { prisma } = await import("@/lib/db");
    await prisma.animStudioSetting.upsert({
      where: { id: "default" },
      update: { enabled: true, paidGenerationEnabled: false, paidMediaEnabled: false },
      create: { id: "default", enabled: true },
    });
  });

  after(async () => {
    const { prisma } = await import("@/lib/db");
    await prisma.$disconnect();
  });

  async function castSeries(slug: string) {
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
    for (const key of ["ivory", "rosie", "mochi", "romeo", "cookie"]) {
      await prisma.animCharacter.create({
        data: {
          seriesId: series.id,
          key,
          nameEn: key,
          nameVi: key,
          nameRu: key,
          nameKo: key,
          nameZh: key,
        },
      });
    }
    const season = await prisma.animSeason.create({
      data: { seriesId: series.id, number: 1, titleEn: "S1", titleVi: "S1", titleRu: "S1", titleKo: "S1", titleZh: "S1" },
    });
    const episode = await prisma.animEpisode.create({
      data: {
        seasonId: season.id,
        number: 1,
        slug: "e1",
        titleEn: "E1",
        titleVi: "E1",
        titleRu: "E1",
        titleKo: "E1",
        titleZh: "E1",
      },
    });
    return { series, episode };
  }

  it("rolls back an interrupted private image import and rejects unsafe files", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const images = await import("./private-image-import");
    const { series } = await castSeries(`import-${Date.now()}`);
    const png = await sharp({
      create: { width: 24, height: 24, channels: 3, background: { r: 194, g: 71, b: 18 } },
    }).png().toBuffer();
    const second = await sharp({
      create: { width: 26, height: 26, channels: 3, background: { r: 20, g: 40, b: 60 } },
    }).png().toBuffer();

    images.setPrivateImageImportFault("during_commit");
    await assert.rejects(() => images.importPrivateCharacterImages({
      seriesId: series.id,
      staffId: "owner",
      confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      sources: [
        { relativePath: "legacy_v1/ivory/design_sheet.png", bytes: png },
        { relativePath: "legacy_v1/rosie/hero.png", bytes: second },
      ],
    }));
    images.setPrivateImageImportFault(null);
    assert.equal(await prisma.animPrivateImageImport.count({ where: { seriesId: series.id } }), 0);
    assert.equal(await prisma.animPrivateImageItem.count({ where: { seriesId: series.id } }), 0);
    assert.equal(await prisma.animCharacterReference.count({ where: { seriesId: series.id } }), 0);

    const imported = await images.importPrivateCharacterImages({
      seriesId: series.id,
      staffId: "owner",
      confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      sources: [
        { relativePath: "legacy_v1/ivory/design_sheet.png", bytes: png },
        { relativePath: "legacy_v1/rosie/hero.png", bytes: second },
      ],
    });
    assert.equal(imported.items.length, 2);
    const again = await images.importPrivateCharacterImages({
      seriesId: series.id,
      staffId: "owner",
      confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      sources: [
        { relativePath: "legacy_v1/ivory/design_sheet.png", bytes: png },
        { relativePath: "legacy_v1/rosie/hero.png", bytes: second },
      ],
    });
    assert.equal(again.id, imported.id);
    assert.equal(await prisma.animPrivateImageItem.count({ where: { seriesId: series.id } }), 2);

    await assert.rejects(() => images.importPrivateCharacterImages({
      seriesId: series.id,
      staffId: "owner",
      confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      sources: [{ relativePath: "legacy_v1/ivory/broken.png", bytes: png.subarray(0, 20) }],
    }));
    const huge = Buffer.alloc(images.PRIVATE_IMAGE_MAX_BYTES + 1, 1);
    png.copy(huge, 0, 0, 8);
    await assert.rejects(() => images.importPrivateCharacterImages({
      seriesId: series.id,
      staffId: "owner",
      confirm: images.PRIVATE_IMAGE_IMPORT_CONFIRM,
      sources: [{ relativePath: "legacy_v1/ivory/huge.png", bytes: huge }],
    }));
  });

  it("keeps each shot on its own character reference and maps subtitles to that shot", async () => {
    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    const creative = await import("./creative");
    const media = await import("./media-generation");
    const library = await import("./continuity-library");
    const production = await import("./episode-production");
    const voices = await import("./voices");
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
    const { series, episode } = await castSeries(`bind-${Date.now()}`);

    async function approveReference(characterKey: string, color: { r: number; g: number; b: number }) {
      const png = await sharp({
        create: { width: 32, height: 32, channels: 3, background: color },
      }).png().toBuffer();
      const asset = await storeUploadedAsset({
        seriesId: series.id,
        kind: "reference",
        mimeType: "image/png",
        bytes: png,
        source: "upload",
      });
      await prisma.animAsset.update({ where: { id: asset.id }, data: { approved: true } });
      const candidate = await library.registerCharacterReference({
        seriesId: series.id,
        assetId: asset.id,
        characterKey,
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
      return asset;
    }

    const ivory = await approveReference("ivory", { r: 20, g: 120, b: 40 });
    const script = await creative.saveCreativeRevision({
      seriesId: series.id,
      scope: "episode_script",
      targetId: episode.id,
      staffId: "staff-a",
      summary: "Two speakers",
      payload: {
        notes: "Synthetic",
        scenes: [{
          title: "Garden",
          dramaticPurpose: "Meet",
          action: "They speak",
          notes: "",
          shots: [
            {
              camera: "medium",
              durationMs: 20000,
              emotion: "warm",
              speaker: "ivory",
              dialogueVi: "",
              subtitleEn: "",
              cueStartMs: 0,
              cueEndMs: 0,
              visualPrompt: "Ivory waits",
              referenceAssetId: "",
              notes: "",
            },
            {
              camera: "close",
              durationMs: 20000,
              emotion: "playful",
              speaker: "rosie",
              dialogueVi: "Xin chào",
              subtitleEn: "Hello Rosie",
              cueStartMs: 0,
              cueEndMs: 1500,
              visualPrompt: "Rosie speaks",
              referenceAssetId: "",
              notes: "",
            },
          ],
        }],
      },
    });
    await creative.approveCreativeRevision({ revisionId: script.id, staffId: "owner" });
    const started = await production.startEpisodeProduction({
      seriesId: series.id,
      episodeId: episode.id,
      staffId: "staff-a",
    });
    const waitingBoard = await production.advanceEpisodeProduction({
      runId: started.id,
      staffId: "staff-a",
      seriesId: series.id,
    });
    assert.equal(waitingBoard.status, "awaiting_storyboard");
    assert.equal(waitingBoard.scriptRevisionId, script.id);
    const boards = await creative.listCreativeRevisions(series.id, "storyboard", episode.id);
    await creative.approveCreativeRevision({ revisionId: boards[0]!.id, staffId: "owner" });
    const missingRosie = await production.advanceEpisodeProduction({
      runId: started.id,
      staffId: "staff-a",
      seriesId: series.id,
    });
    assert.equal(missingRosie.status, "awaiting_reference");
    assert.equal(missingRosie.errorCode, "missing_approved_reference");
    const requestsBefore = await prisma.animMediaRequest.count({ where: { episodeId: episode.id } });
    assert.equal(requestsBefore, 0);

    const rosie = await approveReference("rosie", { r: 180, g: 40, b: 70 });
    const waitingShots = await production.advanceEpisodeProduction({
      runId: started.id,
      staffId: "staff-a",
      seriesId: series.id,
    });
    assert.equal(waitingShots.status, "awaiting_shot_approval");
    const shotPayload = JSON.parse(waitingShots.payload) as {
      shots: Array<{ requestId: string; characterKey?: string; referenceAssetId?: string }>;
    };
    assert.equal(shotPayload.shots[0]?.characterKey, "ivory");
    assert.equal(shotPayload.shots[0]?.referenceAssetId, ivory.id);
    assert.equal(shotPayload.shots[1]?.characterKey, "rosie");
    assert.equal(shotPayload.shots[1]?.referenceAssetId, rosie.id);
    assert.notEqual(shotPayload.shots[1]?.referenceAssetId, ivory.id);

    for (const shot of shotPayload.shots) {
      await media.approveMediaGeneration({ requestId: shot.requestId, staffId: "owner", seriesId: series.id });
    }
    const waitingVoices = await production.advanceEpisodeProduction({
      runId: started.id,
      staffId: "staff-a",
      seriesId: series.id,
    });
    assert.equal(waitingVoices.status, "awaiting_voice_review");
    const voicePayload = JSON.parse(waitingVoices.payload) as { voices: Array<{ takeId: string }> };
    await voices.approveVoiceLanguage({ takeId: voicePayload.voices[0]!.takeId, staffId: "owner" });
    const waitingTimeline = await production.advanceEpisodeProduction({
      runId: started.id,
      staffId: "staff-a",
      seriesId: series.id,
    });
    const subtitles = JSON.parse(waitingTimeline.payload) as { subtitles: Array<{ shotKey: string; text: string }> };
    assert.equal(subtitles.subtitles[0]?.shotKey, "s2");
    assert.equal(subtitles.subtitles[0]?.text, "Hello Rosie");
    assert.equal(waitingTimeline.scriptRevisionId, script.id);
    assert.equal(waitingTimeline.storyboardRevisionId, boards[0]!.id);
  });

  it("stores an unapproved episode draft and reuses a library fragment", async () => {
    const drafts = await import("./episode-draft");
    const library = await import("./animation-library");
    const { series, episode } = await castSeries(`draft-${Date.now()}`);
    const draft = await drafts.prepareBlackEnvelopeDraft({
      seriesId: series.id,
      episodeId: episode.id,
      staffId: "staff-a",
    });
    assert.equal(draft.status, "draft");
    assert.equal(draft.canonState, "draft");
    const again = await drafts.prepareBlackEnvelopeDraft({
      seriesId: series.id,
      episodeId: episode.id,
      staffId: "staff-a",
    });
    assert.equal(again.id, draft.id);

    const clip = await library.registerAnimationClip({
      seriesId: series.id,
      characterKey: "ivory",
      emotion: "warm",
      action: "look toward the door",
      durationMs: 5000,
      title: "Ivory turns",
      staffId: "staff-a",
    });
    const found = await library.searchAnimationLibrary({
      seriesId: series.id,
      characterKey: "ivory",
      emotion: "warm",
      action: "door",
      minDurationMs: 4000,
      maxDurationMs: 6000,
    });
    assert.equal(found.clips.some((item) => item.id === clip.id), true);
    const other = await library.searchAnimationLibrary({
      seriesId: series.id,
      characterKey: "cookie",
      emotion: "warm",
    });
    assert.equal(other.clips.length, 0);

    const { prisma } = await import("@/lib/db");
    const sharp = (await import("sharp")).default;
    const { storeUploadedAsset } = await import("./catalog");
    await prisma.animStudioSetting.update({ where: { id: "default" }, data: { enabled: true } });
    const png = await sharp({
      create: { width: 20, height: 20, channels: 3, background: { r: 194, g: 71, b: 18 } },
    }).png().toBuffer();
    const asset = await storeUploadedAsset({
      seriesId: series.id,
      kind: "frame",
      mimeType: "image/png",
      bytes: png,
      source: "upload",
    });
    const ready = await library.registerAnimationClip({
      seriesId: series.id,
      characterKey: "rosie",
      emotion: "playful",
      action: "wave",
      durationMs: 4000,
      assetId: asset.id,
      title: "Rosie waves",
      staffId: "staff-a",
    });
    const reused = await library.reuseAnimationClip({ clipId: ready.id, seriesId: series.id });
    assert.equal(reused.assetId, asset.id);
    assert.equal(reused.paid, false);
    assert.equal(reused.clip.reuseCount, 1);
  });

  it("reads a fal result through an injected fetch and does not call a paid provider", async () => {
    const previous = process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT;
    process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = "yes";
    const fal = await import("./providers/fal-result");
    const calls: string[] = [];
    fal.setFalFetchForTests(async (url) => {
      calls.push(String(url));
      if (String(url).includes("/status")) {
        return new Response(JSON.stringify({ status: "COMPLETED", request_id: "req-9" }), { status: 200 });
      }
      if (String(url).includes("billing-events")) {
        return new Response(JSON.stringify({
          billing_events: [{ request_id: "req-9", cost_estimate_nano_usd: 250_000_000, cost_total: 0.25 }],
        }), { status: 200 });
      }
      return new Response(JSON.stringify({
        request_id: "req-9",
        video: { url: "https://v3.fal.media/files/clip.mp4" },
      }), { status: 200 });
    });
    try {
      const result = await fal.readFalMediaResult({
        modelId: "wan-3.0-image-to-video",
        requestId: "req-9",
      });
      assert.equal(result.requestId, "req-9");
      assert.equal(result.costMicros, BigInt(250000));
      assert.equal(result.resultUrl, "https://v3.fal.media/files/clip.mp4");
      assert.equal(calls.some((url) => url.includes("/alibaba/wan-3.0/image-to-video/requests/req-9/status")), true);
      assert.equal(
        calls.some((url) =>
          url.includes("/alibaba/wan-3.0/image-to-video/requests/req-9")
          && !url.includes("/status")
          && !url.includes("billing-events")
        ),
        true,
      );
      assert.equal(calls.some((url) => url.includes("endpoint_id=alibaba%2Fwan-3.0%2Fimage-to-video")), true);
      assert.equal(result.costSource, "billing");
    } finally {
      fal.setFalFetchForTests(null);
      process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = previous;
    }
  });

  it("falls back to the reserved estimate when fal billing-events refuses the API key", async () => {
    const previous = process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT;
    process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = "yes";
    const fal = await import("./providers/fal-result");
    fal.setFalFetchForTests(async (url) => {
      if (String(url).includes("/status")) {
        return new Response(JSON.stringify({ status: "COMPLETED", request_id: "req-bill" }), { status: 200 });
      }
      if (String(url).includes("billing-events")) {
        return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
      }
      return new Response(JSON.stringify({
        request_id: "req-bill",
        video: { url: "https://v3.fal.media/files/clip.mp4" },
      }), { status: 200 });
    });
    try {
      const result = await fal.readFalMediaResult({
        modelId: "wan-3.0-image-to-video",
        requestId: "req-bill",
        fallbackCostMicros: BigInt(50000),
      });
      assert.equal(result.resultUrl, "https://v3.fal.media/files/clip.mp4");
      assert.equal(result.costMicros, BigInt(50000));
      assert.equal(result.costSource, "estimate");
    } finally {
      fal.setFalFetchForTests(null);
      process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = previous;
    }
  });
});
