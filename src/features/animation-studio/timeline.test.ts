import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnimationStudioError } from "./errors";
import { publicUrlForAsset, privateObjectStore } from "./storage";
import {
  pilotOutlineTimeline,
  subtitleFitsSafeArea,
  validateTimelineInput,
  type TimelineInput,
} from "./timeline";

function validTimeline(): TimelineInput {
  return {
    durationMs: 30_000,
    audioAssetId: "audio-1",
    scenes: [
      {
        title: "Shop closes",
        durationMs: 30_000,
        shots: [
          {
            durationMs: 15_000,
            cameraFraming: "wide",
            assetId: "frame-1",
            transition: "cut",
            transitionMs: 0,
            dialogue: [{ language: "vi", startMs: 0, endMs: 2000, text: "Cuối cùng cũng yên." }],
            subtitles: [{ language: "en", startMs: 0, endMs: 2000, text: "Quiet at last." }],
          },
          {
            durationMs: 15_000,
            cameraFraming: "close",
            assetId: "frame-2",
            transition: "fade",
            transitionMs: 300,
            dialogue: [{ language: "vi", startMs: 200, endMs: 2400, text: "Có ai đó gõ cửa." }],
            subtitles: [{ startMs: 200, endMs: 2400, text: "Someone is knocking." }],
          },
        ],
      },
    ],
  };
}

describe("animation timeline bounds", () => {
  it("accepts a 30 second timeline whose shots add up", () => {
    const timeline = validateTimelineInput(validTimeline());
    assert.equal(timeline.durationMs, 30_000);
    assert.equal(timeline.scenes[0].shots.length, 2);
  });

  it("rejects duration outside 30 to 45 seconds and mismatched shot totals", () => {
    assert.throws(() => validateTimelineInput({ ...validTimeline(), durationMs: 20_000 }), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "timeline_bounds";
    });
    const short = validTimeline();
    short.scenes[0].shots[0].durationMs = 10_000;
    assert.throws(() => validateTimelineInput(short), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "timeline_bounds";
    });
  });

  it("rejects subtitles that leave the readable safe area", () => {
    assert.equal(subtitleFitsSafeArea("Quiet at last."), true);
    assert.equal(subtitleFitsSafeArea("A".repeat(43)), false);
    assert.equal(subtitleFitsSafeArea("one\ntwo\nthree"), false);
    const timeline = validTimeline();
    timeline.scenes[0].shots[0].subtitles = [{ startMs: 0, endMs: 1000, text: "A".repeat(43) }];
    assert.throws(() => validateTimelineInput(timeline), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "subtitle_safe_area";
    });
  });

  it("rejects dialogue cues that run past the shot", () => {
    const timeline = validTimeline();
    timeline.scenes[0].shots[0].dialogue = [{ language: "vi", startMs: 0, endMs: 16_000, text: "Quá dài" }];
    assert.throws(() => validateTimelineInput(timeline), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "timeline_bounds";
    });
  });

  it("builds a pilot outline without claiming approved media", () => {
    const outline = validateTimelineInput(pilotOutlineTimeline());
    assert.equal(outline.durationMs, 36_000);
    assert.equal(outline.scenes.length, 6);
    assert.equal(outline.scenes.every((scene) => scene.shots.every((shot) => !shot.assetId)), true);
  });
});

describe("animation private storage adapter", () => {
  it("keeps the local pilot store private", () => {
    const previous = process.env.ANIMATION_STUDIO_STORAGE_BACKEND;
    delete process.env.ANIMATION_STUDIO_STORAGE_BACKEND;
    assert.equal(privateObjectStore().backend, "local");
    assert.equal(publicUrlForAsset(), null);
    if (previous === undefined) delete process.env.ANIMATION_STUDIO_STORAGE_BACKEND;
    else process.env.ANIMATION_STUDIO_STORAGE_BACKEND = previous;
  });

  it("refuses a supabase backend that is not configured", () => {
    const previous = process.env.ANIMATION_STUDIO_STORAGE_BACKEND;
    const previousBucket = process.env.ANIMATION_STUDIO_SUPABASE_BUCKET;
    process.env.ANIMATION_STUDIO_STORAGE_BACKEND = "supabase";
    delete process.env.ANIMATION_STUDIO_SUPABASE_BUCKET;
    assert.throws(() => privateObjectStore(), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "storage_unconfigured";
    });
    process.env.ANIMATION_STUDIO_SUPABASE_BUCKET = "catalog";
    assert.throws(() => privateObjectStore(), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "storage_unconfigured";
    });
    if (previous === undefined) delete process.env.ANIMATION_STUDIO_STORAGE_BACKEND;
    else process.env.ANIMATION_STUDIO_STORAGE_BACKEND = previous;
    if (previousBucket === undefined) delete process.env.ANIMATION_STUDIO_SUPABASE_BUCKET;
    else process.env.ANIMATION_STUDIO_SUPABASE_BUCKET = previousBucket;
  });
});
