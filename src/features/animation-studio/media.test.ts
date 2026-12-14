import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertMediaRequestSupported, mediaCapability } from "./media-capabilities";
import { buildFalInput } from "./providers/fal";
import { voiceLineIssues, nextPreviewTicket, previewTicketCurrent } from "./voices";

describe("media capabilities", () => {
  it("keeps Wan, Hailuo, and Kling reference controls distinct", () => {
    const wan = mediaCapability("wan-3.0-reference-to-video");
    const hailuo = mediaCapability("hailuo-2.3-standard-image-to-video");
    const kling = mediaCapability("kling-2.5-turbo-pro-image-to-video");
    assert.equal(wan?.referenceMode, "reference_images");
    assert.equal(hailuo?.referenceMode, "first_frame");
    assert.equal(kling?.referenceMode, "first_and_last_frame");
    assert.equal(hailuo?.aspectRatios.length, 0);
    assert.equal(
      assertMediaRequestSupported(hailuo!, {
        durationSec: 5,
        aspectRatio: "9:16",
        resolution: "768p",
        hasReference: true,
      }),
      "unsupported_duration",
    );
    assert.equal(wan?.estimateMicros({ durationSec: 5, resolution: "720p" }), BigInt(500000));
    assert.equal(hailuo?.estimateMicros({ durationSec: 6, resolution: "768p" }), BigInt(280000));
  });

  it("builds model-specific fal inputs", () => {
    const wan = buildFalInput({
      modelId: "wan-3.0-image-to-video",
      prompt: "gentle turn",
      imageUrl: "https://example.invalid/frame.png",
      durationSec: 5,
      aspectRatio: "9:16",
      resolution: "720p",
    });
    assert.equal(wan.endpoint, "alibaba/wan-3.0/image-to-video");
    assert.equal(wan.body.start_image_url, "https://example.invalid/frame.png");
    const kling = buildFalInput({
      modelId: "kling-2.5-turbo-pro-image-to-video",
      prompt: "gentle turn",
      imageUrl: "https://example.invalid/frame.png",
      endImageUrl: "https://example.invalid/end.png",
      durationSec: 5,
      aspectRatio: "9:16",
      resolution: "720p",
    });
    assert.equal(kling.body.image_url, "https://example.invalid/frame.png");
    assert.equal(kling.body.tail_image_url, "https://example.invalid/end.png");
    assert.equal(kling.body.duration, "5");
  });

  it("rejects incomplete voice lines and stale previews", () => {
    assert.deepEqual(
      voiceLineIssues({
        characterKey: "",
        emotion: "neutral",
        dialogueVi: "Xin chao",
        subtitleEn: "",
        startMs: 0,
        endMs: 1000,
      }),
      ["missing_speaker", "missing_subtitle"],
    );
    const first = nextPreviewTicket("staff-episode");
    const second = nextPreviewTicket("staff-episode");
    assert.equal(previewTicketCurrent("staff-episode", first), false);
    assert.equal(previewTicketCurrent("staff-episode", second), true);
  });
});
