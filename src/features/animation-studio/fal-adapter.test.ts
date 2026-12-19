import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "crypto";
import { describe, it } from "node:test";
import {
  assertFalResultUrl,
  costMicrosFromBillingEvent,
  extractFalVideoUrl,
  falQueueAppId,
  falQueueUrls,
} from "./providers/fal-result";
import { setFalJwksLoaderForTests, verifyFalWebhookSignature } from "./fal-webhook";
import { blackEnvelopeDraft, blackEnvelopeDurationMs } from "./episode-draft";
import { firstShotGenerationPlan } from "./character-canon";

describe("fal result adapter", () => {
  it("builds queue URLs from the full model endpoint path", () => {
    assert.equal(falQueueAppId("alibaba/wan-3.0/image-to-video"), "alibaba/wan-3.0/image-to-video");
    const urls = falQueueUrls("alibaba/wan-3.0/image-to-video", "req-1");
    assert.equal(urls.statusUrl, "https://queue.fal.run/alibaba/wan-3.0/image-to-video/requests/req-1/status");
    assert.equal(urls.resultUrl, "https://queue.fal.run/alibaba/wan-3.0/image-to-video/requests/req-1");
    assert.equal(
      falQueueUrls("fal-ai/wan/v2.2-a14b/image-to-video/turbo", "req-2").statusUrl,
      "https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video/turbo/requests/req-2/status",
    );
  });

  it("reads a video result URL and rejects an untrusted host", () => {
    assert.equal(
      extractFalVideoUrl({ video: { url: "https://v3.fal.media/files/clip.mp4" } }),
      "https://v3.fal.media/files/clip.mp4",
    );
    assert.throws(() => extractFalVideoUrl({ video: { url: "https://evil.example/clip.mp4" } }));
    assert.throws(() => assertFalResultUrl("http://fal.media/clip.mp4"));
  });

  it("converts a billing event into integer micro-units", () => {
    assert.equal(
      costMicrosFromBillingEvent({ request_id: "req-1", cost_total: 0.25, cost_estimate_nano_usd: 250_000_000 }, "req-1"),
      BigInt(250000),
    );
    assert.throws(() => costMicrosFromBillingEvent({ request_id: "req-1", cost_estimate_nano_usd: 250_000_000 }, "req-1"));
    assert.throws(() => costMicrosFromBillingEvent({ request_id: "other", cost_total: 0.25 }, "req-1"));
  });

  it("accepts an official fal webhook signature and rejects a stale timestamp", async () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
    setFalJwksLoaderForTests(async () => [{ x: Buffer.from(raw).toString("base64url") }]);
    const body = Buffer.from(JSON.stringify({ request_id: "req-1", status: "OK" }));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const message = Buffer.from(["req-1", "user-1", timestamp, (await import("crypto")).createHash("sha256").update(body).digest("hex")].join("\n"));
    const signatureHex = sign(null, message, privateKey).toString("hex");
    assert.equal(await verifyFalWebhookSignature({
      requestId: "req-1",
      userId: "user-1",
      timestamp,
      signatureHex,
      body,
    }), true);
    assert.equal(await verifyFalWebhookSignature({
      requestId: "req-1",
      userId: "user-1",
      timestamp: String(Number(timestamp) - 1000),
      signatureHex,
      body,
    }), false);
    setFalJwksLoaderForTests(null);
  });

  it("keeps the first episode draft inside 30 to 45 seconds", () => {
    const draft = blackEnvelopeDraft();
    const duration = blackEnvelopeDurationMs(draft);
    assert.equal(duration >= 30000 && duration <= 45000, true);
    assert.equal(draft.scenes.some((scene) => scene.shots.some((shot) => shot.dialogueVi.includes("hết giờ làm"))), true);
    assert.equal(draft.notes.includes("Not approved"), true);
    const plan = firstShotGenerationPlan();
    assert.equal(plan.paid, false);
    assert.equal(plan.modelId, "wan-2.2-turbo-image-to-video");
    assert.equal(plan.estimates[0]?.estimatedCostMicros, 50000);
    assert.equal(plan.estimates[1]?.estimatedCostMicros, 100000);
  });
});
