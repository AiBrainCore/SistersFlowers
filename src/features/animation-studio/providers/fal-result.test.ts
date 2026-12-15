import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { readFalMediaResult, setFalFetchForTests } from "./fal-result";

describe("readFalMediaResult billing fallback", () => {
  const previous = process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT;

  afterEach(() => {
    setFalFetchForTests(null);
    if (previous === undefined) delete process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT;
    else process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = previous;
  });

  it("uses fallbackCostMicros when billing-events returns 403", async () => {
    process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = "yes";
    setFalFetchForTests(async (url) => {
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
    const result = await readFalMediaResult({
      modelId: "wan-3.0-image-to-video",
      requestId: "req-bill",
      fallbackCostMicros: BigInt(50000),
    });
    assert.equal(result.resultUrl, "https://v3.fal.media/files/clip.mp4");
    assert.equal(result.costMicros, BigInt(50000));
    assert.equal(result.costSource, "estimate");
  });

  it("maps incomplete status to provider_result_unverified, not provider_status_failed", async () => {
    process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT = "yes";
    setFalFetchForTests(async () =>
      new Response(JSON.stringify({ status: "IN_PROGRESS", request_id: "req-wait" }), { status: 200 }),
    );
    await assert.rejects(
      () => readFalMediaResult({ modelId: "wan-3.0-image-to-video", requestId: "req-wait" }),
      (error: unknown) => error instanceof Error && "code" in error && (error as { code?: string }).code === "provider_result_unverified",
    );
  });
});
