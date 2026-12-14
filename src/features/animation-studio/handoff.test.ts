import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapIvoryHandoff, normalizeCreativeImportText } from "./handoff";
import { parseCreativePackage } from "./creative";

const synthetic = {
  schema: "ivory-handoff-v2",
  status: "pending_import_review",
  characters: [
    {
      id_hint: "oliver",
      name: "Cookie",
      gender: "male",
      private_inspiration: "staff-note-a",
      species: "olive tree",
      voice_direction: "calm",
      aliases: ["Oliver"],
    },
    {
      id_hint: "mochi",
      name: "Mochi",
      gender: "female",
      private_inspiration: "staff-note-b",
      species: "cat",
      voice_direction: "playful",
      aliases: [],
    },
  ],
  assets: [
    {
      path: "visual_candidates/board.png",
      sha256: "a".repeat(64),
      status: "candidate",
      type: "multi_character_reference_board",
    },
  ],
  fictional_relationship_status: "proposed",
  voice_status: "direction_only",
  legacy_status: "superseded_reference",
};

describe("ivory handoff mapping", () => {
  it("maps handoff v2 onto schema 1 without approving candidates", () => {
    const mapped = mapIvoryHandoff(synthetic, "synthetic-series");
    const pack = parseCreativePackage(mapped.packageJson);
    assert.equal(pack.schemaVersion, 1);
    assert.equal(pack.seriesSlug, "synthetic-series");
    const bible = pack.bible as { characters: Array<{ key: string; gender: string; inspiration: string }>; relationships: unknown[] };
    assert.equal(bible.characters[0]?.key, "cookie");
    assert.equal(bible.characters[1]?.gender, "female");
    assert.equal(bible.characters[0]?.inspiration, "staff-note-a");
    assert.equal(bible.relationships.length, 0);
    assert.equal(mapped.notes.some((note) => note.code === "candidate_unapproved"), true);
    assert.equal(mapped.notes.some((note) => note.code === "relationships_proposed"), true);
    assert.equal(mapped.notes.some((note) => note.code === "oliver_mapped_to_cookie"), true);
    assert.equal(mapped.notes.some((note) => note.code === "mochi_ninja_identity"), true);
    assert.equal(mapped.notes.some((note) => note.code === "voice_direction_only"), true);
  });

  it("leaves native packages unchanged", () => {
    const raw = JSON.stringify({ schemaVersion: 1, seriesSlug: "synthetic-series" });
    const normalized = normalizeCreativeImportText(raw);
    assert.equal(normalized.handoff, false);
    assert.equal(normalized.raw, raw);
  });
});
