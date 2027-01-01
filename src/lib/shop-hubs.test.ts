import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { resolveShopHub, shopHubPaths, shopCanonicalPath, parseShopSearch, DANANG_SALES_HUBS, danangSalesPath, shopHubPathsWithStock } from "@/lib/shop-hubs";
import { shopHubCopy } from "@/lib/shop-hub-copy";
import { getDictionary } from "@/i18n/dictionaries";
import { locales } from "@/i18n/config";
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
      {city: "danang", type: "bouquet", flower: "rose", page: "2"},
      {city: "dalat", type: "bouquet", page: "2"},
      {city: "danang", type: "christmas-tree"},
      {city: "danang", category: "birthday,anniversary"},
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

describe("curated Da Nang sales categories", () => {
  it("allows only six city plus facet combinations, all locales and pagination", () => {
    for (const item of DANANG_SALES_HUBS) {
      const raw = { city: "danang", [item.facet]: item.slug };
      const hub = resolveShopHub(raw);
      assert.equal(hub?.kind, "local");
      assert.equal(shopCanonicalPath(raw), danangSalesPath(item));
      assert.equal(shopCanonicalPath({...raw, page: "2"}), danangSalesPath(item) + "&page=2");
      assert.equal(shopCanonicalPath({...raw, page: "2", sort: "price-asc"}), danangSalesPath(item));
      assert.equal(shopCanonicalPath({...raw, color: "pink"}), "/shop");
      for (const locale of locales) {
        const copy = shopHubCopy(getDictionary(locale), hub, locale);
        assert.match(copy.title, /Đà Nẵng|Da Nang|Дананге|다낭|岘港/);
        assert.ok(copy.seoDescription.length > 30);
        assert.equal(copy.path, danangSalesPath(item));
        assert.equal(shopPaginationHref(locale, parseShopSearch(raw), 2, "danang"),
          `/${locale}${danangSalesPath(item)}&page=2`);
      }
    }
  });

  it("filters sitemap hubs by actual published city stock, allowing restoration", () => {
    const product = { productType: "bouquet", cityStock: [],
      categories: [{ category: { slug: "birthday", active: true } }],
      attributes: [{ attribute: { slug: "rose", kind: "flower" } }] };
    const paths = shopHubPathsWithStock([product]);
    assert.ok(paths.includes("/shop?city=danang&type=bouquet"));
    assert.ok(paths.includes("/shop?city=danang&category=birthday"));
    assert.ok(paths.includes("/shop?city=danang&flower=rose"));
    assert.ok(!paths.includes("/shop?city=danang&type=flower-basket"));
    assert.ok(!paths.includes("/shop?type=stand-tray"));
    const noDaNang = { ...product, cityStock: [{ available: false, city: { slug: "danang" } }] };
    assert.ok(!shopHubPathsWithStock([noDaNang]).includes("/shop?city=danang&type=bouquet"));
    const tray = { ...noDaNang, productType: "stand-tray" };
    assert.ok(shopHubPathsWithStock([tray]).includes("/shop?type=stand-tray"));
    assert.ok(!shopHubPathsWithStock([{...tray, cityStock: [...tray.cityStock,
      { available: false, city: { slug: "dalat" } }]}]).includes("/shop?type=stand-tray"));
    assert.ok(!shopHubPathsWithStock([{...product, categories: [{category: {slug: "birthday", active: false}}]}])
      .includes("/shop?city=danang&category=birthday"));
  });
});
