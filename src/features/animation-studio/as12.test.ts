import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertMediaRequestSupported, mediaCapability, modelCanActivate } from "./media-capabilities";
import { buildFalInput } from "./providers/fal";
import { falQueueAppId, falQueueUrls } from "./providers/fal-result";
import { FUTURE_VIDEO_PROVIDERS, videoProviderAdapter } from "./providers/adapter";
import { FIRST_IVORY_SHOT, ivoryPilotEstimates } from "./pilot";
import { checkFalConnection } from "./provider-settings";

describe("AS-12 model schemas and prices", () => {
  it("maps Wan 2.2 Turbo with image_url and a per-clip price", () => {
    const model = mediaCapability("wan-2.2-turbo-image-to-video");
    assert.equal(model?.endpoint, "fal-ai/wan/v2.2-a14b/image-to-video/turbo");
    assert.equal(model?.billingUnit, "clip");
    assert.equal(model?.estimateMicros({ durationSec: 5, resolution: "480p" }), BigInt(50000));
    assert.equal(model?.estimateMicros({ durationSec: 5, resolution: "720p" }), BigInt(100000));
    assert.equal(model?.estimateMicros({ durationSec: 5, resolution: "580p" }), BigInt(75000));
    const built = buildFalInput({
      modelId: "wan-2.2-turbo-image-to-video",
      prompt: "gentle turn",
      imageUrl: "https://example.invalid/frame.png",
      durationSec: 5,
      aspectRatio: "9:16",
      resolution: "480p",
    });
    assert.equal(built.body.image_url, "https://example.invalid/frame.png");
    assert.equal("start_image_url" in built.body, false);
    assert.equal("duration" in built.body, false);
    assert.equal(built.body.resolution, "480p");
    assert.equal(built.body.aspect_ratio, "9:16");
    assert.equal(falQueueAppId(built.endpoint), "fal-ai/wan/v2.2-a14b/image-to-video/turbo");
    assert.equal(
      falQueueUrls(built.endpoint, "req-2").statusUrl,
      "https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video/turbo/requests/req-2/status",
    );
  });

  it("maps H3 image and reference schemas with official per-second prices", () => {
    const turbo = mediaCapability("h3-max-turbo-image-to-video");
    const max = mediaCapability("h3-max-image-to-video");
    const reference = mediaCapability("h3-max-reference-to-video");
    assert.equal(turbo?.estimateMicros({ durationSec: 5, resolution: "480p" }), BigInt(125000));
    assert.equal(max?.estimateMicros({ durationSec: 5, resolution: "480p" }), BigInt(250000));
    assert.equal(reference?.estimateMicros({ durationSec: 5, resolution: "480p" }), BigInt(250000));
    assert.equal(turbo?.billingUnit, "second");
    const built = buildFalInput({
      modelId: "h3-max-turbo-image-to-video",
      prompt: "gentle turn",
      imageUrl: "https://example.invalid/frame.png",
      durationSec: 5,
      aspectRatio: "9:16",
      resolution: "480p",
    });
    assert.equal(built.endpoint, "minimax/h3-max-turbo/image-to-video");
    assert.equal(built.body.image_url, "https://example.invalid/frame.png");
    assert.equal(built.body.duration, 5);
    assert.equal(built.body.resolution, "480P");
    assert.equal(built.body.prompt_expansion_mode, "disabled");
    assert.equal("start_image_url" in built.body, false);
    const ref = buildFalInput({
      modelId: "h3-max-reference-to-video",
      prompt: "Image 1 is Ivory.",
      imageUrl: "https://example.invalid/frame.png",
      durationSec: 5,
      aspectRatio: "9:16",
      resolution: "768p",
    });
    assert.deepEqual(ref.body.reference_image_urls, ["https://example.invalid/frame.png"]);
    assert.equal(ref.body.aspect_ratio, "9:16");
    assert.equal(ref.body.resolution, "768P");
    assert.equal(falQueueAppId(built.endpoint), "minimax/h3-max-turbo/image-to-video");
  });

  it("keeps Kling inactive until its price is verified and ignores endpoint remaps", () => {
    const kling = mediaCapability("kling-2.5-turbo-pro-image-to-video");
    assert.equal(kling?.pricingVerified, false);
    assert.equal(modelCanActivate(kling!), false);
    const previous = process.env.ANIMATION_MODEL_WAN_2_2_TURBO_IMAGE_TO_VIDEO;
    process.env.ANIMATION_MODEL_WAN_2_2_TURBO_IMAGE_TO_VIDEO = "alibaba/wan-3.0/image-to-video";
    assert.equal(mediaCapability("wan-2.2-turbo-image-to-video")?.endpoint, "fal-ai/wan/v2.2-a14b/image-to-video/turbo");
    if (previous === undefined) delete process.env.ANIMATION_MODEL_WAN_2_2_TURBO_IMAGE_TO_VIDEO;
    else process.env.ANIMATION_MODEL_WAN_2_2_TURBO_IMAGE_TO_VIDEO = previous;
    assert.equal(
      assertMediaRequestSupported(kling!, {
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "720p",
        hasReference: true,
      }),
      null,
    );
    const built = buildFalInput({
      modelId: "kling-2.5-turbo-pro-image-to-video",
      prompt: "gentle turn",
      imageUrl: "https://example.invalid/frame.png",
      durationSec: 5,
      aspectRatio: "9:16",
      resolution: "720p",
    });
    assert.equal(built.body.image_url, "https://example.invalid/frame.png");
    assert.equal(built.body.duration, "5");
  });

  it("keeps the provider adapter independent of later providers", () => {
    assert.equal(videoProviderAdapter("fal")?.implemented, true);
    assert.equal(videoProviderAdapter("replicate"), null);
    assert.equal(FUTURE_VIDEO_PROVIDERS.every((provider) => provider.implemented === false), true);
  });

  it("estimates the four Ivory pilot trials from official page rates", () => {
    const trials = ivoryPilotEstimates();
    assert.equal(trials.length, 4);
    assert.deepEqual(trials.map((trial) => trial.estimatedCostMicros), [50000, 100000, 125000, 250000]);
    assert.equal(trials.reduce((sum, trial) => sum + trial.estimatedCostMicros, 0), 525000);
    assert.equal(trials.every((trial) => trial.durationSec === 5 && trial.aspectRatio === "9:16"), true);
  });

  it("keeps the first live Ivory shot on Wan 2.2 Turbo 480p", () => {
    assert.equal(FIRST_IVORY_SHOT.modelId, "wan-2.2-turbo-image-to-video");
    assert.equal(FIRST_IVORY_SHOT.resolution, "480p");
    assert.equal(FIRST_IVORY_SHOT.estimatedCostMicros, BigInt(50000));
    assert.equal(FIRST_IVORY_SHOT.maxCostMicros, BigInt(100000));
    assert.equal(modelCanActivate(mediaCapability(FIRST_IVORY_SHOT.modelId)!), true);
  });

  it("checks the fal connection without a paid generation when no key is configured", async () => {
    const previousFal = process.env.FAL_KEY;
    const previousSecrets = process.env.ANIMATION_SECRETS_KEY;
    delete process.env.FAL_KEY;
    delete process.env.ANIMATION_SECRETS_KEY;
    const testUrl = process.env.ANIMATION_STUDIO_TEST_DATABASE_URL || process.env.DATABASE_URL;
    if (testUrl) {
      process.env.DATABASE_URL = testUrl;
      process.env.DIRECT_URL = testUrl;
      const { prisma } = await import("@/lib/db");
      await prisma.animProviderSecret.deleteMany({ where: { provider: "fal" } });
    }
    const result = await checkFalConnection();
    assert.equal(result.ok, false);
    assert.equal(result.paid, false);
    assert.equal(result.reason, "key_missing");
    if (previousFal) process.env.FAL_KEY = previousFal;
    if (previousSecrets) process.env.ANIMATION_SECRETS_KEY = previousSecrets;
  });
});
