import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "@/middleware";
import duplicatePairs from "../../scripts/data/visual-duplicate-pairs.json";

const origin = "https://sistersflowers.vn";
const locales = ["vi", "en", "ru", "ko", "zh"];

describe("retired visual duplicate URL policy", () => {
  it("passes all 12 retired slugs through to ordinary product lookup in all five locales", async () => {
    assert.equal(duplicatePairs.length, 12);
    for (const locale of locales) {
      for (const { drop } of duplicatePairs) {
        const path = `/${locale}/shop/${drop}`;
        const result = await middleware(new NextRequest(`${origin}${path}`));
        // NextResponse.next() is not the final page status: the unchanged product
        // page calls notFound() for absent or unpublished products.
        assert.equal(result.headers.get("location"), null, path);
        assert.equal(result.headers.get("x-middleware-next"), "1", path);
        assert.equal(result.headers.get("x-middleware-request-x-pathname"), path);
      }
    }
  });

  it("does not rewrite any retained product slug, locale, or store context", async () => {
    for (const locale of locales) {
      for (const { keep } of duplicatePairs) {
        const path = `/${locale}/shop/${keep}`;
        const result = await middleware(new NextRequest(`${origin}${path}?store_code=SF-DALAT`));
        assert.equal(result.headers.get("location"), null, path);
        assert.equal(result.headers.get("x-middleware-request-x-pathname"), path);
        assert.equal(result.headers.get("x-middleware-request-x-locale"), locale);
        assert.equal(result.cookies.get("sf_city")?.value, "dalat");
      }
    }
  });

  it("preserves the unrelated legacy rose query and locale-selection redirects", async () => {
    for (const locale of locales) {
      const rose = await middleware(new NextRequest(`${origin}/${locale}/shop?style=rose&city=danang`));
      assert.equal(rose.status, 308);
      const location = new URL(rose.headers.get("location")!);
      assert.equal(location.pathname, `/${locale}/shop`);
      assert.equal(location.searchParams.get("flower"), "rose");
      assert.equal(location.searchParams.get("city"), "danang");
      assert.equal(location.searchParams.has("style"), false);
    }
    const locale = await middleware(new NextRequest(`${origin}/shop/basket-img-0950`, {
      headers: { cookie: "sf_locale=ru" },
    }));
    assert.equal(locale.status, 307);
    assert.equal(new URL(locale.headers.get("location")!).pathname, "/ru/shop/basket-img-0950");
  });
});
