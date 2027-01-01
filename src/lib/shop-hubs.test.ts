import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { resolveShopHub, shopHubPaths, shopCanonicalPath } from "@/lib/shop-hubs";
import { parseCatalogSearchParams, shopPaginationHref } from "@/lib/catalog-query";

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
    assert.equal(resolveShopHub({ city: "dalat", page: "2" })?.path, "/shop?city=dalat");
    assert.equal(resolveShopHub({ city: "danang", sort: "price-asc" })?.path, "/shop?city=danang");
  });

  it("lists stable hub paths for the sitemap", () => {
    const paths = shopHubPaths();
    assert.ok(paths.includes("/shop?city=danang"));
    assert.ok(paths.includes("/shop?type=bouquet"));
    assert.ok(paths.includes("/shop?category=congratulations"));
    assert.ok(paths.includes("/shop?flower=rose"));
  });
});

describe("catalog canonical pagination", () => {
  it("keeps real paginated listings distinct with stable hub parameters", () => {
    assert.equal(shopCanonicalPath({page: "2"}), "/shop?page=2");
    assert.equal(shopCanonicalPath({city: "danang", page: "3"}), "/shop?city=danang&page=3");
    assert.equal(shopCanonicalPath({city: "dalat", page: "2"}), "/shop?city=dalat&page=2");
    assert.equal(shopCanonicalPath({type: "bouquet", page: "2"}), "/shop?type=bouquet&page=2");
    assert.equal(shopCanonicalPath({category: "birthday", page: "2"}), "/shop?category=birthday&page=2");
    assert.equal(shopCanonicalPath({flower: "rose", page: "2"}), "/shop?flower=rose&page=2");
    assert.equal(shopCanonicalPath({city: "danang", page: "1"}), "/shop?city=danang");
    assert.equal(shopCanonicalPath({city: "danang", page: "99"}, 3), "/shop?city=danang&page=3");
    assert.equal(shopCanonicalPath({city: "danang", sort: "price-asc", page: "2"}), "/shop?city=danang");
  });

  it("does not create indexable URLs for combined, search, price, or sort filters", () => {
    for (const raw of [
      {city: "danang", type: "bouquet", page: "2"},
      {q: "roses", page: "2"},
      {min: "500000", page: "2"},
      {sort: "price-desc", page: "2"},
      {flower: "lily", page: "2"},
      {color: "pink", page: "2"},
    ]) {
      assert.equal(shopCanonicalPath(raw), "/shop");
    }
  });

  it("preserves the explicit city and filters when paging in every locale", () => {
    for (const locale of ["vi", "en", "ru", "ko", "zh"]) {
      const query = parseCatalogSearchParams({type: "bouquet", flower: "rose", page: "2"});
      const url = new URL(shopPaginationHref(locale, query, 3, "danang"), "https://sistersflowers.vn");
      assert.equal(url.pathname, `/${locale}/shop`);
      assert.equal(url.searchParams.get("city"), "danang");
      assert.equal(url.searchParams.get("type"), "bouquet");
      assert.equal(url.searchParams.get("flower"), "rose");
      assert.equal(url.searchParams.get("page"), "3");
      assert.equal(shopPaginationHref(locale, {}, 1, "dalat"), `/${locale}/shop?city=dalat`);
      assert.equal(shopPaginationHref(locale, {}, 2), `/${locale}/shop?page=2`);
      assert.equal(shopPaginationHref(locale, {}, 2, "danang"), `/${locale}/shop?city=danang&page=2`);
    }
  });
});

describe("sitemap delivery hubs and reliable modification dates", () => {
  it("includes both delivery city URLs and does not use generation time as lastmod", () => {
    const source = readFileSync("src/app/sitemap.ts", "utf8");
    assert.ok(source.includes('path: "/delivery?city=danang"'));
    assert.ok(source.includes('path: "/delivery?city=dalat"'));
    assert.doesNotMatch(source, /lastModified:\s*(now|new Date\()/);
    assert.match(source, /lastModified: product\.updatedAt/);
  });
});
