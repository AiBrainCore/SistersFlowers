import assert from "node:assert/strict";
import { createHash } from "crypto";
import { describe, it } from "node:test";
import {
  PRODUCTION_MANIFEST_VERSION,
  packageKeyForManifest,
  parseProductionManifest,
} from "./production-import";
import { falQueueAppId, falQueueUrls } from "./providers/fal-result";
import { ivoryPilotFalQueueUrls } from "./fal-reconcile";
import { AnimationStudioError } from "./errors";

describe("production package manifest", () => {
  const pngSha = createHash("sha256").update("x").digest("hex");

  it("accepts a 120s master with three parts", () => {
    const manifest = parseProductionManifest({
      version: PRODUCTION_MANIFEST_VERSION,
      seriesSlug: "ivory",
      seasonNumber: 1,
      episodeNumber: 1,
      episodeSlug: "episode-01",
      durationSec: 120,
      titles: { en: "A", vi: "A", ru: "A", ko: "A", zh: "A" },
      files: [
        { role: "master", path: "master.mp4", mimeType: "video/mp4", sha256: pngSha, byteSize: 10 },
        { role: "part", path: "p1.mp4", mimeType: "video/mp4", sha256: pngSha, byteSize: 10, partNumber: 1, durationSec: 40 },
        { role: "part", path: "p2.mp4", mimeType: "video/mp4", sha256: pngSha, byteSize: 10, partNumber: 2, durationSec: 40 },
        { role: "part", path: "p3.mp4", mimeType: "video/mp4", sha256: pngSha, byteSize: 10, partNumber: 3, durationSec: 40 },
      ],
    });
    assert.equal(manifest.durationSec, 120);
    assert.equal(manifest.files.filter((file) => file.role === "part").length, 3);
    assert.equal(packageKeyForManifest(manifest).length, 64);
  });

  it("rejects missing master and oversized duration", () => {
    assert.throws(
      () => parseProductionManifest({
        version: PRODUCTION_MANIFEST_VERSION,
        seriesSlug: "ivory",
        seasonNumber: 1,
        episodeNumber: 1,
        episodeSlug: "episode-01",
        durationSec: 40,
        titles: { en: "A", vi: "A", ru: "A", ko: "A", zh: "A" },
        files: [{ role: "poster", path: "p.jpg", mimeType: "image/jpeg", sha256: pngSha, byteSize: 10 }],
      }),
      (error: unknown) => error instanceof AnimationStudioError && error.code === "master_video_required",
    );
    assert.throws(
      () => parseProductionManifest({
        version: PRODUCTION_MANIFEST_VERSION,
        seriesSlug: "ivory",
        seasonNumber: 1,
        episodeNumber: 1,
        episodeSlug: "episode-01",
        durationSec: 900,
        titles: { en: "A", vi: "A", ru: "A", ko: "A", zh: "A" },
        files: [{ role: "master", path: "m.mp4", mimeType: "video/mp4", sha256: pngSha, byteSize: 10 }],
      }),
      (error: unknown) => error instanceof AnimationStudioError && error.code === "invalid_duration",
    );
  });
});

describe("fal queue URL fix for Wan 2.2 Turbo", () => {
  it("keeps the full endpoint path", () => {
    const endpoint = "fal-ai/wan/v2.2-a14b/image-to-video/turbo";
    assert.equal(falQueueAppId(endpoint), endpoint);
    const urls = ivoryPilotFalQueueUrls("01a278fd-1d23-7780-b2b3-46abd7f27266");
    assert.equal(
      urls.statusUrl,
      "https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video/turbo/requests/01a278fd-1d23-7780-b2b3-46abd7f27266/status",
    );
    assert.equal(
      falQueueUrls(endpoint, "req").resultUrl,
      "https://queue.fal.run/fal-ai/wan/v2.2-a14b/image-to-video/turbo/requests/req",
    );
  });
});
