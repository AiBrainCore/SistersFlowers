import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AnimationStudioError } from "./errors";
import {
  clearReadAloudCache,
  normalizeReadAloudInput,
  prepareReadAloudText,
  synthesizeReadAloud,
} from "./read-aloud";

describe("animation studio read aloud", () => {
  it("speaks prose and keeps citations while dropping delivery tags", () => {
    const spoken = prepareReadAloudText(
      "# Line\n**Finally.** No humans. [laugh] See [1] and `Mochi`.\n```\nsecret\n```\n[note] stays",
    );
    assert.match(spoken, /Finally\. No humans\./);
    assert.match(spoken, /\[1\]/);
    assert.match(spoken, /Mochi/);
    assert.match(spoken, /Code block omitted/);
    assert.match(spoken, /\[note\] stays/);
    assert.doesNotMatch(spoken, /\[laugh\]/);
    assert.doesNotMatch(spoken, /```/);
    assert.doesNotMatch(spoken, /\*\*/);
  });

  it("keeps whisper markup from changing delivery and accepts Vietnamese", () => {
    const spoken = prepareReadAloudText("<whisper>Cuối cùng cũng không còn con người.</whisper>");
    assert.equal(spoken, "Cuối cùng cũng không còn con người.");
    const normalized = normalizeReadAloudInput({ text: spoken, language: "vi", cueDurationMs: 2400 });
    assert.equal(normalized.language, "vi");
    assert.equal(normalized.voiceId, "eve");
  });

  it("does not call Grok TTS while paid generation stays off", async () => {
    clearReadAloudCache();
    let called = false;
    await assert.rejects(
      () =>
        synthesizeReadAloud(
          { text: "Cuối cùng cũng không còn con người.", language: "vi", cueDurationMs: 3000 },
          {
            paidGenerationEnabled: false,
            apiKey: "test-key",
            fetchImpl: (async () => {
              called = true;
              return new Response("no");
            }) as typeof fetch,
          },
        ),
      (error: unknown) => error instanceof AnimationStudioError && error.code === "paid_generation_disabled",
    );
    assert.equal(called, false);
  });

  it("returns preview audio and reports whether the spoken line fits the cue", async () => {
    clearReadAloudCache();
    const audio = Buffer.alloc(64, 7);
    const result = await synthesizeReadAloud(
      { text: "Finally. No humans.", language: "en", cueDurationMs: 2000 },
      {
        paidGenerationEnabled: true,
        apiKey: "test-key",
        fetchImpl: (async (_url, init) => {
          const body = JSON.parse(String(init?.body || "{}")) as { language?: string; voice_id?: string };
          assert.equal(body.language, "en");
          assert.equal(body.voice_id, "eve");
          return new Response(audio, { status: 200, headers: { "content-type": "audio/mpeg" } });
        }) as typeof fetch,
        probeDurationMs: async () => 1600,
      },
    );
    assert.equal(result.durationMs, 1600);
    assert.equal(result.fitsCue, true);
    assert.equal(result.contentType, "audio/mpeg");
  });
});
