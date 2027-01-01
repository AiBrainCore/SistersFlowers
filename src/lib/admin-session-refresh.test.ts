import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { needsAuthRefresh } from "../middleware";

describe("Supabase session refresh routing", () => {
  it("does not make a remote customer auth request on staff pages or actions", () => {
    for (const path of ["/admin", "/admin/login", "/admin/orders/new", "/admin/orders/123"]) {
      assert.equal(needsAuthRefresh(path), false, path);
    }
  });

  it("continues refreshing customer sessions for APIs, auth and checkout", () => {
    for (const path of ["/api/orders", "/auth/callback", "/vi/account", "/en/checkout"]) {
      assert.equal(needsAuthRefresh(path), true, path);
    }
    assert.equal(needsAuthRefresh("/vi/shop"), false);
  });
});
