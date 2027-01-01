import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";

const origin = "https://sistersflowers.vn";

describe("partner voucher route", () => {
  it("serves the existing root page without sending it to a missing locale route", async () => {
    for (const path of ["/voucher", "/voucher/"]) {
      const response = await middleware(new NextRequest(`${origin}${path}`));
      assert.equal(response.headers.get("x-middleware-next"), "1");
      assert.equal(response.headers.get("location"), null);
    }
  });

  it("returns old locale-prefixed voucher links to the existing page", async () => {
    for (const locale of ["vi", "en", "ru", "ko", "zh"]) {
      const response = await middleware(
        new NextRequest(`${origin}/${locale}/voucher?ref=partner`),
      );
      assert.equal(response.status, 308);
      assert.equal(
        response.headers.get("location"),
        `${origin}/voucher?ref=partner`,
      );
    }
  });

  it("keeps normal locale selection for unrelated routes", async () => {
    const response = await middleware(new NextRequest(`${origin}/shop`, {
      headers: { cookie: "sf_locale=ko" },
    }));
    assert.equal(response.status, 307);
    assert.equal(new URL(response.headers.get("location")!).pathname, "/ko/shop");
  });
});
