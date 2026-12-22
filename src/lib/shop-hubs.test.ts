import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveShopHub, shopHubPaths } from "@/lib/shop-hubs";

describe("resolveShopHub", () => {
  it("keeps city, type, occasion, and rose hubs separate", () => {
    assert.equal(resolveShopHub({ city: "dalat" })?.path, "/shop?city=dalat");
    assert.equal(
      resolveShopHub({ type: "flower-basket" })?.path,
      "/shop?type=flower-basket",
    );
    assert.equal(
      resolveShopHub({ category: "birthday" })?.path,
      "/shop?category=birthday",
    );
    assert.equal(resolveShopHub({ flower: "rose" })?.path, "/shop?flower=rose");
  });

  it("rejects combined or thin filter URLs", () => {
    assert.equal(resolveShopHub({ city: "dalat", type: "bouquet" }), null);
    assert.equal(resolveShopHub({ category: "wedding" }), null);
    assert.equal(resolveShopHub({ flower: "lily" }), null);
    assert.equal(resolveShopHub({ city: "dalat", page: "2" }), null);
  });

  it("lists stable hub paths for the sitemap", () => {
    const paths = shopHubPaths();
    assert.ok(paths.includes("/shop?city=danang"));
    assert.ok(paths.includes("/shop?type=bouquet"));
    assert.ok(paths.includes("/shop?category=congratulations"));
    assert.ok(paths.includes("/shop?flower=rose"));
  });
});
