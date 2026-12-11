import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeAuthNextPath } from "@/lib/auth-next-path";

describe("safeAuthNextPath", () => {
  it("allows same-locale checkout", () => {
    assert.equal(safeAuthNextPath("/en/checkout", "en"), "/en/checkout");
  });

  it("rejects external and protocol-relative", () => {
    assert.equal(safeAuthNextPath("https://evil.example/x", "en"), null);
    assert.equal(safeAuthNextPath("//evil.example/x", "en"), null);
  });

  it("prefixes bare /checkout with locale", () => {
    assert.equal(safeAuthNextPath("/checkout", "vi"), "/vi/checkout");
  });
});
