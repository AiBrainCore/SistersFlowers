import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { averageFromSums, engagementFromProduct } from "@/lib/product-votes";

describe("product vote averages", () => {
  it("returns null with no ratings", () => {
    assert.equal(averageFromSums(0, 0), null);
  });

  it("rounds to one decimal", () => {
    assert.equal(averageFromSums(14, 3), 4.7);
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
