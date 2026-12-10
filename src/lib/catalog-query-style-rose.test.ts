import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rewriteLegacyShopStyleRose } from "./catalog-query";

describe("rewriteLegacyShopStyleRose", () => {
  it("maps style=rose to flower=rose", () => {
    const input = new URLSearchParams("style=rose");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, true);
    assert.equal(searchParams.get("style"), null);
    assert.equal(searchParams.get("flower"), "rose");
  });

  it("keeps other styles and merges flower", () => {
    const input = new URLSearchParams("style=rose,mix&flower=lily&type=bouquet");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, true);
    assert.equal(searchParams.get("style"), "mix");
    assert.equal(searchParams.get("flower"), "lily,rose");
    assert.equal(searchParams.get("type"), "bouquet");
  });

  it("no-ops when rose is absent", () => {
    const input = new URLSearchParams("style=mix&flower=rose");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, false);
    assert.equal(searchParams.get("style"), "mix");
    assert.equal(searchParams.get("flower"), "rose");
  });
});
