import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clearDeliveryCache, remember } from "./cache";

describe("delivery cache", () => {
  it("loads once and then serves the cached value", async () => {
    clearDeliveryCache();
    let loads = 0;
    const load = async () => {
      loads += 1;
      return "place";
    };
    const first = await remember("place:1", 60_000, load);
    const second = await remember("place:1", 60_000, load);
    assert.equal(first.cache, "miss");
    assert.equal(second.cache, "hit");
    assert.equal(loads, 1);
  });

  it("deduplicates identical in-flight loads", async () => {
    clearDeliveryCache();
    let loads = 0;
    const load = () =>
      new Promise<string>((resolve) => {
        loads += 1;
        setTimeout(() => resolve("route"), 20);
      });
    const [first, second] = await Promise.all([
      remember("route:1", 60_000, load),
      remember("route:1", 60_000, load),
    ]);
    assert.equal(loads, 1);
    assert.equal(first.value, "route");
    assert.equal(second.cache, "dedupe");
  });
});
