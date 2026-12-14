import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnimationStudioError } from "./errors";
import { assertSupabaseBucketPrivate } from "./storage";
import { inspectEpisodeCues, subtitlesCoverDialogue, voiceChunkFitsCue } from "./timeline-cues";
import { timelineContentSha256 } from "./timeline-manifest";
import { validateTimelineInput, type TimelineInput } from "./timeline";

function timeline(): TimelineInput {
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
            transition: "dissolve",
            transitionMs: 400,
            dialogue: [{ language: "vi", startMs: 200, endMs: 2400, text: "Có ai đó gõ cửa." }],
            subtitles: [{ startMs: 200, endMs: 2400, text: "Someone is knocking." }],
          },
        ],
      },
    ],
  };
}

describe("animation timeline audit regressions", () => {
  it("accepts a dissolve after the first shot and keeps whole-episode subtitle order", () => {
    const saved = validateTimelineInput(timeline());
    assert.equal(saved.scenes[0].shots[1].transition, "dissolve");
    const cues = inspectEpisodeCues(saved.scenes[0].shots);
    assert.equal(cues.length, 2);
    assert.equal(cues[1].startMs, 15_200);
  });

  it("rejects a subtitle that overlaps only part of a Vietnamese line", () => {
    assert.equal(
      subtitlesCoverDialogue({ startMs: 0, endMs: 2000 }, [{ startMs: 0, endMs: 2000 }]),
      true,
    );
    assert.equal(
      subtitlesCoverDialogue({ startMs: 0, endMs: 2000 }, [{ startMs: 0, endMs: 800 }]),
      false,
    );
    const input = timeline();
    input.scenes[0].shots[0].subtitles = [{ startMs: 0, endMs: 900, text: "Quiet at last." }];
    assert.throws(() => validateTimelineInput(input), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "subtitle_gap";
    });
  });

  it("changes the timeline content hash when dialogue or subtitle text changes", () => {
    const base = {
      durationMs: 30_000,
      notes: "",
      audioAssetId: "audio-1",
      logoAssetId: null,
      scenes: [
        {
          sortOrder: 1,
          title: "Shop closes",
          durationMs: 30_000,
          shots: [
            {
              sortOrder: 1,
              durationMs: 30_000,
              cameraFraming: "wide",
              assetId: "frame-1",
              cropMode: "cover",
              cropX: 50,
              cropY: 50,
              transition: "cut",
              transitionMs: 0,
              logoSafe: true,
              dialogue: [{ language: "vi", startMs: 0, endMs: 2000, text: "Yên.", audioAssetId: null }],
              subtitles: [{ language: "en", startMs: 0, endMs: 2000, text: "Quiet." }],
            },
          ],
        },
      ],
    };
    const changed = structuredClone(base);
    changed.scenes[0].shots[0].subtitles[0].text = "Still quiet.";
    assert.notEqual(timelineContentSha256(base), timelineContentSha256(changed));
    assert.equal(timelineContentSha256(base), timelineContentSha256(structuredClone(base)));
  });

  it("rejects a Vietnamese line that has no English subtitle", () => {
    const input = timeline();
    input.scenes[0].shots[1].subtitles = [{ startMs: 8000, endMs: 10_000, text: "Later caption." }];
    assert.throws(() => validateTimelineInput(input), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "subtitle_gap";
    });
  });

  it("rejects subtitles that are too short to read", () => {
    const input = timeline();
    input.scenes[0].shots[0].subtitles = [{ startMs: 0, endMs: 400, text: "Quiet at last." }];
    input.scenes[0].shots[0].dialogue = [{ language: "vi", startMs: 0, endMs: 400, text: "Yên." }];
    assert.throws(() => validateTimelineInput(input), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "subtitle_timing";
    });
  });

  it("rejects a dissolve on the first shot", () => {
    const input = timeline();
    input.scenes[0].shots[0].transition = "dissolve";
    input.scenes[0].shots[0].transitionMs = 400;
    assert.throws(() => validateTimelineInput(input), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "invalid_transition";
    });
  });

  it("rejects overlapping Vietnamese dialogue in one shot", () => {
    const input = timeline();
    input.scenes[0].shots[0].dialogue = [
      { language: "vi", startMs: 0, endMs: 1800, text: "Câu một." },
      { language: "vi", startMs: 900, endMs: 2200, text: "Câu hai." },
    ];
    input.scenes[0].shots[0].subtitles = [{ startMs: 0, endMs: 2200, text: "Two lines overlap." }];
    assert.throws(() => validateTimelineInput(input), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "dialogue_overlap";
    });
  });

  it("accepts a voice chunk only when it fits the dialogue window", () => {
    assert.equal(voiceChunkFitsCue(1200, 2000), true);
    assert.equal(voiceChunkFitsCue(80, 2000), false);
    assert.equal(voiceChunkFitsCue(2600, 2000), false);
  });

  it("rejects a Supabase bucket that is public or unverified", () => {
    assert.throws(() => assertSupabaseBucketPrivate({ name: "animation-private", public: true }), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "storage_bucket_not_private";
    });
    assert.throws(() => assertSupabaseBucketPrivate({ name: "animation-private" }), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "storage_bucket_not_private";
    });
    assert.throws(() => assertSupabaseBucketPrivate(null), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "storage_bucket_not_private";
    });
    assert.doesNotThrow(() => assertSupabaseBucketPrivate({ name: "animation-private", public: false }));
    assert.throws(() => assertSupabaseBucketPrivate({ name: "catalog", public: false }), (error: unknown) => {
      return error instanceof AnimationStudioError && error.code === "storage_unconfigured";
    });
  });
});
