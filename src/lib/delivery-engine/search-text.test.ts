import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  meaningfulSearchLength,
  normalizeSearchText,
  shouldSearchAddress,
} from "./search-text";

describe("delivery search text", () => {
  it("normalizes repeated spaces", () => {
    assert.equal(normalizeSearchText("  53   Luong  "), "53 Luong");
  });

  it("does not search before five meaningful characters", () => {
    assert.equal(shouldSearchAddress("Lươn"), false);
    assert.equal(shouldSearchAddress("Luong"), true);
    assert.equal(meaningfulSearchLength("53 - "), 2);
  });
});
