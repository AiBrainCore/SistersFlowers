import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { averageFromSums, engagementFromProduct } from "@/lib/product-votes";

describe("product vote averages", () => {
  it("returns null with no ratings", () => {
    assert.equal(averageFromSums(0, 0), null);
  });

  it("ceils to one decimal", () => {
    // 14/3 ≈ 4.666… → 4.7
    assert.equal(averageFromSums(14, 3), 4.7);
    // 19/4 = 4.75 → 4.8 (never show 4.0 for a mid average)
    assert.equal(averageFromSums(19, 4), 4.8);
    // 13/3 ≈ 4.333… → 4.4 (ceil, not round-half)
    assert.equal(averageFromSums(13, 3), 4.4);
    // Exact tenths stay exact
    assert.equal(averageFromSums(16, 4), 4);
    assert.equal(averageFromSums(15, 3), 5);
  });

  it("maps engagement fields", () => {
    const e = engagementFromProduct(
      { likeCount: 5, ratingSum: 9, ratingCount: 2 },
      { liked: true, stars: 4 },
    );
    assert.equal(e.likeCount, 5);
    assert.equal(e.ratingAverage, 4.5);
    assert.equal(e.liked, true);
    assert.equal(e.myStars, 4);
  });
});
