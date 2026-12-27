import assert from "node:assert/strict";
import test from "node:test";
import {
  GUEST_REVIEW_POOL,
  STUDIO_GOOGLE_PROFILES,
  latestGuestReviews,
} from "./guest-reviews";

test("homepage selects the three newest Google reviews", () => {
  assert.deepEqual(
    latestGuestReviews().map((r) => r.id),
    ["google-dalat-furin", "google-dalat-tien", "google-dalat-thu-nguyen"],
  );
});

test("newer reviews from either store come first and duplicates are removed", () => {
  const newer = {
    ...GUEST_REVIEW_POOL.find((r) => r.studio === "danang")!,
    id: "new-danang",
    quote: "A newer review",
    publishedAt: "2026-12-26T00:00:00.000Z",
  };
  const result = latestGuestReviews(3, [
    ...GUEST_REVIEW_POOL,
    newer,
    { ...newer, id: "duplicate" },
  ]);
  assert.deepEqual(
    result.map((r) => r.id),
    ["new-danang", "google-dalat-furin", "google-dalat-tien"],
  );
  assert.deepEqual(latestGuestReviews(3, []), []);
});

test("store review counts match the verified Google listings", () => {
  assert.deepEqual(
    STUDIO_GOOGLE_PROFILES.map((p) => [p.slug, p.rating, p.reviewCount]),
    [
      ["danang", 5, 9],
      ["dalat", 4.8, 24],
    ],
  );
});
