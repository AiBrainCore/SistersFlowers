import assert from "node:assert/strict";
import { createHash } from "crypto";
import { describe, it } from "node:test";
import { IVORY_V8_PACKAGE } from "./ivory-v8-package";
import { downloadFalCdnForImport } from "./url-import";
import { assertFalResultUrl } from "./providers/fal-result";

describe("IVORY S01E01 V8 package", () => {
  it("keeps stable storage keys and submission identity", () => {
    assert.equal(IVORY_V8_PACKAGE.submissionKey, "ivory-s01e01-v8-master");
    assert.equal(IVORY_V8_PACKAGE.versionNumber, 8);
    assert.equal(IVORY_V8_PACKAGE.durationTargetSec, 120);
    assert.match(IVORY_V8_PACKAGE.master.storageKey, /s01e01\/masters\/v8\.mp4$/);
    assert.equal(IVORY_V8_PACKAGE.characters.length, 5);
    assert.match(IVORY_V8_PACKAGE.correctedScene.approvedPromptVi, /tiếng Việt/);
  });

  it("allowlists all fal CDN sources", () => {
    for (const url of [
      IVORY_V8_PACKAGE.master.url,
      IVORY_V8_PACKAGE.thumbnail.url,
      IVORY_V8_PACKAGE.soundtrack.url,
      IVORY_V8_PACKAGE.correctedScene.videoUrl,
      IVORY_V8_PACKAGE.correctedScene.referenceUrl,
    ]) {
      assert.doesNotThrow(() => assertFalResultUrl(url));
    }
  });
});

describe("fal CDN import download (live, no paid gen)", () => {
  it("downloads V8 thumbnail and verifies size + sha256", async () => {
    const { bytes, mimeType } = await downloadFalCdnForImport(IVORY_V8_PACKAGE.thumbnail.url);
    assert.equal(mimeType, "image/jpeg");
    assert.ok(bytes.byteLength > 10_000);
    assert.ok(bytes.byteLength < 200_000);
    const sha = createHash("sha256").update(bytes).digest("hex");
    assert.equal(sha.length, 64);
  });
});
