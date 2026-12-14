import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareCreativePayloads,
  emptyBible,
  inspectContinuity,
  parseBible,
  parseCreativePackage,
  parseFutureIdeas,
  parseScript,
  renderScriptBody,
} from "./creative";
import { canApproveAnimationStudio, canUseAnimationStudio } from "./authz";
import { isCityScope } from "@/lib/staff-roles";

describe("creative studio validation", () => {
  it("rejects a package without schema version 1", () => {
    assert.throws(() => parseCreativePackage(JSON.stringify({ seriesSlug: "ivory" })));
    assert.throws(() => parseCreativePackage("{"));
  });

  it("keeps future season ideas as drafts", () => {
    const ideas = parseFutureIdeas({
      ideas: [{ seasonNumber: 2, direction: "Synthetic garden night", status: "canon" }],
    });
    assert.equal(ideas.ideas[0]?.status, "draft");
  });

  it("renders scene dialogue without treating it as approved canon", () => {
    const script = parseScript({
      notes: "Working draft only.",
      scenes: [{
        title: "Shop closes",
        dramaticPurpose: "Open the night",
        action: "The lights dim.",
        shots: [{
          camera: "wide",
          durationMs: 4000,
          speaker: "ivory",
          dialogueVi: "Xin chào",
          subtitleEn: "Hello",
          cueStartMs: 0,
          cueEndMs: 1200,
        }],
      }],
    });
    const body = renderScriptBody(script);
    assert.match(body, /Xin chào/);
    assert.match(body, /EN: Hello/);
  });

  it("compares changed bible fields", () => {
    const changed = compareCreativePayloads(
      JSON.stringify({ ...emptyBible(), premise: "A" }),
      JSON.stringify({ ...emptyBible(), premise: "B", tone: "warm" }),
    );
    assert.deepEqual(changed.sort(), ["premise", "tone"]);
  });

  it("flags continuity issues without rewriting canon", () => {
    const findings = inspectContinuity({
      characterKeys: ["ivory", "cookie"],
      consistency: [{ key: "ivory", consistencyNotes: "elegant cactus" }],
      bible: parseBible({
        premise: "Oliver waits by the window",
        characters: [{ key: "ivory", appearance: "striped scarf", inspiration: "private note" }],
        relationships: [{ fromKey: "ivory", toKey: "ghost", kind: "friend" }],
      }),
      scripts: [{
        episodeId: "ep-1",
        episodeNumber: 1,
        script: parseScript({
          scenes: [{
            title: "Door",
            action: "A customer can speak",
            shots: [
              { speaker: "unknown", dialogueVi: "Chào", subtitleEn: "", cueStartMs: 10, cueEndMs: 4 },
              { speaker: "ivory", dialogueVi: "The lamp is the admirer", subtitleEn: "The lamp is the admirer", cueStartMs: 0, cueEndMs: 900 },
            ],
          }],
        }),
      }],
      facts: [{
        kind: "secret",
        subject: "admirer",
        statement: "The lamp is the admirer",
        sourceScope: "bible",
        sourceId: "series",
        status: "unrevealed",
      }],
      cookiePresent: true,
      oliverPresent: false,
    });
    const codes = findings.map((finding) => finding.code);
    assert.ok(codes.includes("unknown_character"));
    assert.ok(codes.includes("appearance_review"));
    assert.ok(codes.includes("cookie_name_review"));
    assert.ok(codes.includes("location_rule"));
    assert.ok(codes.includes("missing_subtitle"));
    assert.ok(codes.includes("cue_timing"));
    assert.ok(codes.includes("secret_revealed_early"));
    const mapped = parseBible({
      characters: [
        { key: "oliver", bio: "Strategist", inspiration: "private" },
        { key: "cookie", appearance: "glasses" },
      ],
      relationships: [{ fromKey: "oliver", toKey: "ivory", kind: "advisor" }],
    });
    assert.equal(mapped.characters.length, 1);
    assert.equal(mapped.characters[0]?.key, "cookie");
    assert.equal(mapped.characters[0]?.inspiration, "private");
    assert.equal(mapped.relationships[0]?.fromKey, "cookie");
  });

  it("keeps creative approval owner-only and requires a known city scope", () => {
    assert.equal(canUseAnimationStudio("manager"), true);
    assert.equal(canUseAnimationStudio("florist"), false);
    assert.equal(canApproveAnimationStudio("manager"), false);
    assert.equal(canApproveAnimationStudio("owner"), true);
    assert.equal(isCityScope("dalat"), true);
    assert.equal(isCityScope("paris"), false);
  });
});
