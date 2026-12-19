import assert from "node:assert/strict";
import { readFileSync } from "fs";
import { join } from "path";
import { describe, it } from "node:test";
import { IVORY_V17_INVENTORY, IVORY_V17_STORAGE } from "./ivory-v17-package";
import { assertFalResultUrl } from "./providers/fal-result";
import { URL_IMPORT_LARGE_AUDIO_MAX_BYTES, URL_IMPORT_MAX_BYTES } from "./url-import";

describe("IVORY S01E01 V17 inventory", () => {
  it("has exactly one master and twelve ordered scenes", () => {
    assert.equal(IVORY_V17_INVENTORY.versionNumber, 17);
    assert.equal(IVORY_V17_INVENTORY.scenes.length, 12);
    for (let i = 0; i < 12; i += 1) {
      assert.equal(IVORY_V17_INVENTORY.scenes[i].sceneNumber, i + 1);
      assert.equal(IVORY_V17_INVENTORY.scenes[i].startMs, i * 10_000);
      assert.equal(IVORY_V17_INVENTORY.scenes[i].durationMs, 10_000);
    }
    assert.match(IVORY_V17_STORAGE.master, /ivory-s01e01-v17-master\.mp4$/);
  });

  it("allowlists fal CDN URLs for master, scenes, and audio", () => {
    assert.doesNotThrow(() => assertFalResultUrl(IVORY_V17_INVENTORY.compose.masterUrl));
    assert.doesNotThrow(() => assertFalResultUrl(IVORY_V17_INVENTORY.compose.thumbnailUrl));
    assert.doesNotThrow(() => assertFalResultUrl(IVORY_V17_INVENTORY.soundtrack.originalMp3.url));
    assert.doesNotThrow(() => assertFalResultUrl(IVORY_V17_INVENTORY.soundtrack.normalizedWav.url));
    for (const scene of IVORY_V17_INVENTORY.scenes) {
      assert.doesNotThrow(() => assertFalResultUrl(scene.url));
    }
  });

  it("keeps large-audio path above normalized WAV size", () => {
    assert.ok(URL_IMPORT_LARGE_AUDIO_MAX_BYTES > URL_IMPORT_MAX_BYTES);
    assert.ok(IVORY_V17_INVENTORY.soundtrack.normalizedWav.expectedByteSize > URL_IMPORT_MAX_BYTES);
    assert.ok(IVORY_V17_INVENTORY.soundtrack.normalizedWav.expectedByteSize < URL_IMPORT_LARGE_AUDIO_MAX_BYTES);
  });

  it("does not auto-publish and blocks missing social inventory fields", () => {
    assert.equal(IVORY_V17_INVENTORY.publishing.website, "private_until_owner_approval");
    assert.equal(IVORY_V17_INVENTORY.publishing.social.status, "blocked_missing_inventory_fields");
    const source = readFileSync(join(process.cwd(), "src/features/animation-studio/ivory-v17-import.ts"), "utf8");
    assert.match(source, /subtitleAssetId: ""/);
    assert.match(source, /publishStatus: "ready"/);
    assert.equal(source.includes('publishStatus: "published"'), false);
  });
});
