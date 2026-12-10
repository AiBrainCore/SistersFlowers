import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { rewriteLegacyShopStyleRose } from "./catalog-query";

describe("rewriteLegacyShopStyleRose", () => {
  it("maps style=rose to flower=rose and strips style", () => {
    const input = new URLSearchParams("style=rose");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, true);
    assert.equal(searchParams.get("style"), null);
    assert.equal(searchParams.get("flower"), "rose");
  });

  it("strips mix/garden and keeps other params", () => {
    const input = new URLSearchParams("style=mix,garden&type=bouquet");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, true);
    assert.equal(searchParams.get("style"), null);
    assert.equal(searchParams.get("type"), "bouquet");
  });

  it("rose+mix → flower=rose, no style", () => {
    const input = new URLSearchParams("style=rose,mix&flower=lily");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, true);
    assert.equal(searchParams.get("style"), null);
    assert.equal(searchParams.get("flower"), "lily,rose");
  });

  it("no-ops when style is absent", () => {
    const input = new URLSearchParams("flower=rose&attrStyle=elegant");
    const { changed, searchParams } = rewriteLegacyShopStyleRose(input);
    assert.equal(changed, false);
    assert.equal(searchParams.get("flower"), "rose");
    assert.equal(searchParams.get("attrStyle"), "elegant");
  });
});
