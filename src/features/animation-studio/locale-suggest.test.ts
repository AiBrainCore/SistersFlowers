import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { suggestStudioLocales } from "./locale-suggest";

describe("studio locale suggestions", () => {
  it("fills known series titles in all five languages", () => {
    const suggested = suggestStudioLocales("en", "IVORY — After Hours");
    assert.equal(suggested.values.vi, "IVORY — Sau giờ đóng cửa");
    assert.equal(suggested.values.zh, "IVORY — 打烊之后");
    assert.equal(suggested.paid, false);
    assert.equal(suggested.needsReview, false);
  });

  it("keeps unknown text for review without calling a paid translator", () => {
    const suggested = suggestStudioLocales("vi", "Một cảnh mới");
    assert.equal(suggested.values.vi, "Một cảnh mới");
    assert.equal(suggested.values.en, "Một cảnh mới");
    assert.equal(suggested.needsReview, true);
    assert.equal(suggested.paid, false);
  });
});
