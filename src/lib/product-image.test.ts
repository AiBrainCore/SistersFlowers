import assert from "node:assert/strict";
import { describe, it } from "node:test";
import sharp from "sharp";
import {
  encodeProductImage,
  shortSideBelowRecommendation,
} from "./product-image";

describe("product image masters", () => {
  it("keeps a photo whose shorter side is already above 1600 px", async () => {
    const bytes = await sharp({
      create: { width: 1800, height: 2400, channels: 3, background: "#c24712" },
    })
      .jpeg()
      .toBuffer();
    const encoded = await encodeProductImage(bytes);
    assert.equal(encoded.width, 1800);
    assert.equal(encoded.height, 2400);
    assert.equal(shortSideBelowRecommendation(encoded.width, encoded.height), false);
    const webp = await sharp(encoded.webp).metadata();
    const jpeg = await sharp(encoded.jpeg).metadata();
    assert.equal(webp.width, 1800);
    assert.equal(jpeg.height, 2400);
  });

  it("caps a new master at 4096 px and keeps the stored files under 16 MB", async () => {
    const bytes = await sharp({
      create: {
        width: 5000,
        height: 6200,
        channels: 3,
        background: "#c24712",
        noise: { type: "gaussian", mean: 120, sigma: 28 },
      },
    })
      .jpeg({ quality: 70 })
      .toBuffer();
    assert.ok(bytes.byteLength < 10 * 1024 * 1024);
    const encoded = await encodeProductImage(bytes);
    assert.equal(Math.max(encoded.width, encoded.height), 4096);
    assert.ok(encoded.webp.byteLength < 16 * 1024 * 1024);
    assert.ok(encoded.jpeg.byteLength < 16 * 1024 * 1024);
  });

  it("does not enlarge a smaller original", async () => {
    const bytes = await sharp({
      create: { width: 960, height: 1280, channels: 3, background: "#fff4eb" },
    })
      .png()
      .toBuffer();
    const encoded = await encodeProductImage(bytes);
    assert.equal(encoded.width, 960);
    assert.equal(encoded.height, 1280);
    assert.equal(shortSideBelowRecommendation(encoded.width, encoded.height), true);
  });
});
