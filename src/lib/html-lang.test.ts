import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveHtmlLangFromHeaders } from "@/lib/html-lang";

describe("resolveHtmlLangFromHeaders", () => {
  it("uses x-locale when present", () => {
    assert.equal(
      resolveHtmlLangFromHeaders({ localeHeader: "zh", pathnameHeader: "/en" }),
      "zh-CN",
    );
    assert.equal(
      resolveHtmlLangFromHeaders({ localeHeader: "ko" }),
      "ko",
    );
  });

  it("falls back to the first pathname segment", () => {
    assert.equal(
      resolveHtmlLangFromHeaders({
        pathnameHeader: "/ru/shop/basket-img-0935",
      }),
      "ru",
    );
  });

  it("defaults to Vietnamese for admin / unknown paths", () => {
    assert.equal(
      resolveHtmlLangFromHeaders({ pathnameHeader: "/admin/orders" }),
      "vi",
    );
    assert.equal(resolveHtmlLangFromHeaders({}), "vi");
  });
});
