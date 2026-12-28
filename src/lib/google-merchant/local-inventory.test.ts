import "./test-async-storage";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import { prisma } from "@/lib/db";
import { locales } from "@/i18n/config";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { citySlugForStoreCode } from "@/lib/local-stores";
import {
  buildGoogleMerchantFeed,
  merchantFeedToTsv,
  merchantFeedToXml,
} from "./feed";
import { buildCombinedMerchantFeed } from "./combined-feed";
import {
  buildLocalInventoryFeed,
  localInventoryToTsv,
  localInventoryToXml,
  localItemsMissingFromPrimary,
  MERCHANT_LOCAL_STORES,
} from "./local-inventory";
import { GET as primaryXml } from "@/app/feeds/google-merchant.xml/route";
import { GET as primaryTsv } from "@/app/feeds/google-merchant.txt/route";
import { GET as localXml } from "@/app/feeds/google-local-inventory.xml/route";
import { GET as localTsv } from "@/app/feeds/google-local-inventory.txt/route";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = prisma as any;
const cacheGlobal = globalThis as any;
const originals: Array<() => void> = [];

function stub(target: any, key: string, fn: any) {
  const original = target[key];
  target[key] = fn;
  originals.push(() => {
    target[key] = original;
  });
}

let cities: any[];
let products: any[];
let promotions: any[];
let settings: any;

function product(sku: string, overrides: Record<string, any> = {}) {
  return {
    id: `id-${sku}`,
    sku,
    slug: sku.toLowerCase(),
    published: true,
    googleShopping: true,
    productType: "flower-basket",
    price: 500000,
    priceSm: null,
    priceMd: null,
    priceLg: null,
    image: "https://sistersflowers.vn/flower.webp",
    imageFallback: "",
    nameEn: `Flowers ${sku}`,
    nameVi: `Hoa ${sku}`,
    nameRu: `Цветы ${sku}`,
    nameKo: `꽃 ${sku}`,
    nameZh: `鲜花 ${sku}`,
    contentSource: "ai",
    blurbEn: "Handmade flowers",
    blurbVi: "Hoa làm thủ công",
    seoDescriptionEn: "",
    seoDescriptionVi: "",
    storyEn: "",
    storyVi: "",
    cityStock: [],
    categories: [],
    attributes: [],
    analysis: null,
    sortOrder: 0,
    ...overrides,
  };
}

function unavailable(city: "danang" | "dalat") {
  return { cityId: `city-${city}`, available: false, city: { slug: city } };
}

function xmlItems(xml: string) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const out: Record<string, string> = {};
    const body = m[1]!.replace(/<g:shipping>[\s\S]*?<\/g:shipping>/g, "");
    for (const f of body.matchAll(/<g:(\w+)>([^<]*)<\/g:\1>/g)) {
      out[f[1]!] = f[2]!;
    }
    return out;
  });
}

function tsvItems(tsv: string) {
  const [head, ...lines] = tsv.replace(/\n$/, "").split("\n");
  const header = head!.split("\t");
  return lines.map((line) => {
    const cells = line.split("\t");
    assert.equal(cells.length, header.length);
    return Object.fromEntries(header.map((h, i) => [h, cells[i]!]));
  });
}

let previousCache: any;

describe("Google Merchant feeds for both stores", () => {
  before(() => {
    previousCache = cacheGlobal.__incrementalCache;
    cacheGlobal.__incrementalCache = {
      generateSimpleCacheKey: async (key: string) => key,
      get: async () => null,
      set: async () => undefined,
    };
    stub(db.googleMerchantSetting, "upsert", async () => settings);
    stub(
      db.city,
      "findUnique",
      async ({ where }: any) =>
        cities.find((c) => c.slug === where.slug) ?? null,
    );
    stub(db.product, "findMany", async (args: any) => {
      const cityId = args.include.cityStock.where?.cityId;
      return products
        .filter(
          (p) =>
            p.published === args.where.published &&
            p.googleShopping === args.where.googleShopping,
        )
        .map((p) => ({
          ...p,
          cityStock: p.cityStock.filter(
            (s: any) => !cityId || s.cityId === cityId,
          ),
        }));
    });
    stub(db.promotion, "findMany", async ({ where }: any) =>
      promotions.filter(
        (p) =>
          p.active &&
          p.startsAt <= where.startsAt.lte &&
          p.endsAt >= where.endsAt.gte,
      ),
    );
  });

  beforeEach(() => {
    cities = [
      { id: "city-danang", slug: "danang", status: "open" },
      { id: "city-dalat", slug: "dalat", status: "open" },
    ];
    settings = {
      enabled: true,
      defaultLocale: "vi",
      defaultCitySlug: "danang",
      brand: "Sisters Flowers",
      googleProductCategory: "Fresh Cut Flowers",
      shippingFlatVnd: null,
    };
    promotions = [];
    products = [
      product("SF-1", {
        productType: "bouquet",
        priceSm: 450000,
        priceMd: 600000,
        priceLg: null,
      }),
      product("SF-2", { cityStock: [unavailable("danang")] }),
      product("SF-3", { cityStock: [unavailable("dalat")] }),
      product("SF-4", {
        cityStock: [unavailable("danang"), unavailable("dalat")],
      }),
      product("SF-TEST"),
      product("SF-DRAFT", { published: false }),
      product("SF-OFF", { googleShopping: false }),
      product("SF-NOIMAGE", { image: "" }),
      product("SF-NOPRICE", { price: 0 }),
    ];
  });

  after(async () => {
    for (const restore of originals.reverse()) restore();
    if (previousCache === undefined) delete cacheGlobal.__incrementalCache;
    else cacheGlobal.__incrementalCache = previousCache;
    await prisma.$disconnect();
  });

  it("maps each store code to its own city and Google Place ID", () => {
    assert.deepEqual(
      MERCHANT_LOCAL_STORES.map((s) => [
        s.storeCode,
        s.citySlug,
        s.placeId,
        s.active,
      ]),
      [
        ["SF-DALAT", "dalat", "ChIJD3G8K7YTcTERRCQM8wSngQc", true],
        ["SF-DANANG", "danang", "ChIJR3OPOi4ZQjERSv5_hslH2oQ", true],
      ],
    );
    for (const store of MERCHANT_LOCAL_STORES) {
      assert.equal(citySlugForStoreCode(store.storeCode), store.citySlug);
      assert.equal(citySlugForStoreCode(store.placeId), null);
      assert.equal(
        STUDIO_CONTACTS.find((s) => s.slug === store.citySlug)?.placeId,
        store.placeId,
      );
    }
  });

  it("exports both stores with city-specific availability and matching IDs", async () => {
    const local = await buildLocalInventoryFeed({ locale: "vi" });
    assert.equal(local.meta.storeCount, 2);
    assert.deepEqual(
      local.rows.map((r) => `${r.storeCode}:${r.id}`),
      [
        "SF-DALAT:SF-1-sm",
        "SF-DALAT:SF-2",
        "SF-DANANG:SF-1-sm",
        "SF-DANANG:SF-3",
      ],
    );
    for (const locale of ["vi", "en"] as const) {
      for (const store of MERCHANT_LOCAL_STORES) {
        const primary = await buildGoogleMerchantFeed({
          locale,
          citySlug: store.citySlug,
        });
        const rows = local.rows.filter((r) => r.storeCode === store.storeCode);
        assert.deepEqual(
          rows.map((r) => [r.id, r.priceVnd, r.availability]),
          primary.items.map((i) => [i.id, i.priceVnd, i.availability]),
        );
        assert.deepEqual(
          primary.items
            .filter((i) => i.itemGroupId === "SF-1")
            .map((i) => [i.id, i.priceVnd]),
          [["SF-1-sm", 450000]],
        );
        for (const item of primary.items) {
          assert.equal(new URL(item.link).searchParams.get("city"), store.citySlug);
          assert.ok(item.linkTemplate.includes("store_code={store_code}"));
        }
        assert.equal(localItemsMissingFromPrimary(local, primary).length, 1);
      }
    }
  });

  it("exports only the smallest offered size and preselects it on the landing page", async () => {
    products = [
      product("SF-A", { productType: "bouquet", priceSm: 450000, priceMd: 850000, priceLg: 1500000 }),
      product("SF-B", { productType: "bouquet", priceSm: null, priceMd: 700000, priceLg: 900000 }),
      product("SF-C", { productType: "christmas-tree", priceSm: 900000, priceMd: 1500000, priceLg: 3000000 }),
      product("SF-D", { productType: "flower-basket", price: 600000, priceSm: 100000 }),
    ];
    for (const locale of locales) {
      const feed = await buildCombinedMerchantFeed({ locale });
      assert.deepEqual(
        feed.items.map((i) => [i.id, i.priceVnd, new URL(i.link).searchParams.get("size")]),
        [
          ["SF-A-sm", 450000, "sm"],
          ["SF-B-md", 700000, "md"],
          ["SF-C-sm", 900000, "sm"],
          ["SF-D", 600000, null],
        ],
      );
      const local = await buildLocalInventoryFeed({ locale });
      assert.equal(local.rows.length, 8);
      assert.ok(local.rows.every((r) => feed.items.some((i) => i.id === r.id && i.priceVnd === r.priceVnd)));
    }
  });

  it("serves equivalent XML and TSV without invented quantities or excluded destinations", async () => {
    const x = await localXml(
      new Request("https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=vi"),
    );
    const t = await localTsv(
      new Request("https://sistersflowers.vn/feeds/google-local-inventory.txt?lang=vi"),
    );
    assert.equal(x.status, 200);
    assert.equal(x.headers.get("X-Local-Inventory-Stores"), "2");
    assert.equal(x.headers.get("X-Local-Inventory-Rows"), "4");
    assert.equal(t.headers.get("X-Local-Inventory-Rows"), "4");
    assert.match(x.headers.get("Cache-Control") || "", /s-maxage=900/);
    const xml = xmlItems(await x.text());
    const tsv = tsvItems(await t.text());
    assert.equal(xml.length, tsv.length);
    xml.forEach((row, i) => {
      assert.equal(row.quantity, undefined);
      assert.equal(tsv[i]!.quantity, undefined);
      assert.equal(row.pickup_method, "buy");
      assert.equal(row.pickup_sla, "same day");
      for (const [key, value] of Object.entries(row)) {
        assert.equal(tsv[i]![key], value);
      }
    });

    for (const city of ["danang", "dalat"]) {
      const px = await primaryXml(
        new Request(
          `https://sistersflowers.vn/feeds/google-merchant.xml?city=${city}&lang=vi`,
        ),
      );
      const pt = await primaryTsv(
        new Request(
          `https://sistersflowers.vn/feeds/google-merchant.txt?city=${city}&lang=vi`,
        ),
      );
      const body = await px.text();
      const text = await pt.text();
      assert.doesNotMatch(body + text, /excluded_destination/);
      assert.deepEqual(
        xmlItems(body).map((r) => [r.id, r.price, r.availability]),
        tsvItems(text).map((r) => [r.id, r.price, r.availability]),
      );
    }
  });

  it("exports city-specific promotions and their dates in every format", async () => {
    const startsAt = new Date(Date.now() - 60 * 60 * 1000);
    const endsAt = new Date(Date.now() + 60 * 60 * 1000);
    promotions = [
      {
        id: "promo",
        percentOff: 20,
        startsAt,
        endsAt,
        active: true,
        cityId: "city-danang",
        categoryId: null,
        products: [{ productId: "id-SF-1" }],
      },
      {
        id: "expired",
        percentOff: 50,
        startsAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
        endsAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        active: true,
        cityId: null,
        categoryId: null,
        products: [],
      },
    ];
    settings.shippingFlatVnd = 30000;
    const primary = await buildGoogleMerchantFeed({
      locale: "vi",
      citySlug: "danang",
    });
    const local = await buildLocalInventoryFeed();
    const px = xmlItems(merchantFeedToXml(primary));
    const pt = tsvItems(merchantFeedToTsv(primary));
    const lx = xmlItems(localInventoryToXml(local));
    const lt = tsvItems(localInventoryToTsv(local));

    assert.equal(px[0]!.price, "450000 VND");
    assert.equal(px[0]!.sale_price, "360000 VND");
    assert.equal(pt[0]!.sale_price, px[0]!.sale_price);
    assert.equal(
      pt[0]!.sale_price_effective_date,
      px[0]!.sale_price_effective_date,
    );
    assert.ok(px[0]!.sale_price_effective_date!.length <= 51);
    assert.equal(
      pt[0]!["shipping(country:service:price)"],
      "VN:Standard:30000 VND",
    );

    const dn = lx.find(
      (r) => r.store_code === "SF-DANANG" && r.id === "SF-1-sm",
    )!;
    const dl = lx.find(
      (r) => r.store_code === "SF-DALAT" && r.id === "SF-1-sm",
    )!;
    assert.equal(dn.sale_price, "360000 VND");
    assert.equal(dn.sale_price_effective_date, px[0]!.sale_price_effective_date);
    assert.equal(dl.sale_price, undefined);
    assert.equal(dl.price, "450000 VND");
    assert.equal(
      lt.find((r) => r.store_code === "SF-DANANG" && r.id === "SF-1-sm")!
        .sale_price,
      "360000 VND",
    );
  });

  it("removes duplicate IDs caused by SKU and variant collisions", async () => {
    products.push(product("SF-1-sm"));
    const primary = await buildGoogleMerchantFeed({ citySlug: "danang" });
    assert.equal(primary.items.filter((i) => i.id === "SF-1-sm").length, 1);
    assert.ok(
      primary.issues.some((i) => i.reason === "duplicate_id_SF-1-sm"),
    );
    const local = await buildLocalInventoryFeed();
    const keys = local.rows.map((r) => `${r.storeCode}:${r.id}`);
    assert.equal(new Set(keys).size, keys.length);
  });

  it("reflects catalog changes and omits local inventory for closed or missing cities", async () => {
    products[0].cityStock = [unavailable("danang")];
    let local = await buildLocalInventoryFeed();
    assert.ok(
      !local.rows.some(
        (r) => r.storeCode === "SF-DANANG" && r.id.startsWith("SF-1-"),
      ),
    );
    assert.ok(
      local.rows.some(
        (r) => r.storeCode === "SF-DALAT" && r.id === "SF-1-sm",
      ),
    );

    cities[0].status = "inactive";
    local = await buildLocalInventoryFeed();
    assert.deepEqual([...new Set(local.rows.map((r) => r.storeCode))], [
      "SF-DALAT",
    ]);
    assert.equal(local.meta.storeCount, 1);

    cities = cities.filter((c) => c.slug !== "danang");
    local = await buildLocalInventoryFeed();
    assert.deepEqual([...new Set(local.rows.map((r) => r.storeCode))], [
      "SF-DALAT",
    ]);
  });

  it("exports all five languages for both cities with identical products and prices", async () => {
    products = [
      product("SF-1", {
        productType: "bouquet",
        priceSm: 450000,
        priceMd: 600000,
        nameVi: "Bó hoa hồng",
        nameEn: "Rose bouquet",
        nameRu: "Букет роз",
        nameKo: "장미 꽃다발",
        nameZh: "玫瑰花束",
        blurbVi: "Bó hoa hồng thủ công.",
        blurbEn: "Handmade rose bouquet.",
        blurbRu: "Букет роз, собранный вручную.",
        blurbKo: "정성껏 만든 장미 꽃다발입니다.",
        blurbZh: "手工制作的玫瑰花束。",
        analysis: {
          mainFlowers: ["rose"],
          secondaryFlowers: [],
          occasions: ["birthday"],
          wrapping: "Wrapped in white paper with a red ribbon.",
          arrangementType: "bouquet",
        },
      }),
    ];
    const expected = {
      vi: ["Bó hoa hồng", "hoa hồng"],
      en: ["Rose bouquet", "roses"],
      ru: ["Букет роз", "роз"],
      ko: ["장미 꽃다발", "장미"],
      zh: ["玫瑰花束", "玫瑰"],
    } as const;

    for (const city of ["danang", "dalat"]) {
      const baseline = await buildGoogleMerchantFeed({ locale: "vi", citySlug: city });
      for (const locale of locales) {
        const x = await primaryXml(
          new Request(
            `https://sistersflowers.vn/feeds/google-merchant.xml?city=${city}&lang=${locale}`,
          ),
        );
        const t = await primaryTsv(
          new Request(
            `https://sistersflowers.vn/feeds/google-merchant.txt?city=${city}&lang=${locale}`,
          ),
        );
        const xml = xmlItems(await x.text());
        const tsv = tsvItems(await t.text());
        assert.deepEqual(
          xml.map((i) => [i.id, i.price, i.availability]),
          baseline.items.map((i) => [i.id, `${i.priceVnd} VND`, i.availability]),
        );
        assert.equal(xml.length, 1);
        xml.forEach((item, index) => {
          assert.ok(item.title!.startsWith(expected[locale][0]));
          assert.ok(item.description!.includes(expected[locale][1]));
          assert.equal(item.title, tsv[index]!.title);
          assert.equal(item.description, tsv[index]!.description);
          assert.ok(item.link!.includes(`/${locale}/shop/`));
          assert.ok(item.link_template!.includes(`/${locale}/shop/`));
        });
        if (locale === "ru" || locale === "ko" || locale === "zh") {
          assert.doesNotMatch(xml[0]!.description!, /Wrapped|white paper|Rose bouquet/);
        }
        const local = await buildLocalInventoryFeed({ locale });
        assert.equal(local.rows.length, 2);
      }
    }

    settings.defaultLocale = "ko";
    assert.equal((await buildGoogleMerchantFeed()).meta.locale, "ko");

    products[0].nameRu = "";
    const missing = await buildGoogleMerchantFeed({ locale: "ru", citySlug: "danang" });
    assert.equal(missing.items.length, 0);
    assert.ok(missing.issues.some((i) => i.reason === "missing_translation_ru"));

    products[0].nameRu = "Букет роз";
    products[0].nameVi = "";
    const missingVi = await buildGoogleMerchantFeed({ locale: "vi", citySlug: "danang" });
    assert.equal(missingVi.items.length, 0);
    assert.ok(missingVi.issues.some((i) => i.reason === "missing_translation_vi"));
    assert.ok(missingVi.items.every((item) => !item.title.includes("Rose bouquet")));
    products[0].nameVi = "Bó hoa hồng";
  });

  it("rebuilds Merchant facts after create, edit, and a later reprocess", async () => {
    products = [
      product("SF-LIFE", {
        productType: "bouquet",
        price: 450000,
        nameRu: "Букет роз",
        nameKo: "장미 꽃다발",
        nameZh: "玫瑰花束",
        contentSource: "manual",
        attributes: [
          { confidence: 1, attribute: { kind: "flower", slug: "rose" } },
          { confidence: 1, attribute: { kind: "color", slug: "red" } },
        ],
        categories: [{ categoryId: "birthday", category: { slug: "birthday" } }],
        analysis: {
          mainFlowers: ["lily"],
          secondaryFlowers: [],
          colors: ["pink"],
          occasions: ["romance"],
          wrapping: "Wrapped in white paper.",
          arrangementType: "bouquet",
          confidence: 0.8,
        },
      }),
    ];
    const created = await buildGoogleMerchantFeed({ locale: "en", citySlug: "danang" });
    assert.equal(created.items[0]?.id, "SF-LIFE");
    assert.equal(created.items[0]?.color, "Red");
    assert.match(created.items[0]?.description || "", /roses/);
    assert.doesNotMatch(created.items[0]?.description || "", /lilies|pink/);

    products[0].contentSource = "manual";
    products[0].attributes = [
      { confidence: 1, attribute: { kind: "flower", slug: "rose" } },
      { confidence: 1, attribute: { kind: "color", slug: "white" } },
    ];
    const edited = await buildGoogleMerchantFeed({ locale: "vi", citySlug: "danang" });
    const again = await buildGoogleMerchantFeed({ locale: "vi", citySlug: "danang" });
    assert.equal(edited.items[0]?.color, "Trắng");
    assert.deepEqual(again.items, edited.items);
    assert.match(edited.items[0]?.description || "", /trắng/);

    products[0].aiStatus = "error";
    products[0].aiError = "translation failed";
    const failed = await buildGoogleMerchantFeed({ locale: "en", citySlug: "danang" });
    assert.equal(failed.items.length, 1);
    assert.ok(failed.issues.some((issue) => issue.reason === "generation_error"));
  });

  it("returns empty feeds when the owner disables the Merchant feed", async () => {
    settings.enabled = false;
    const local = await buildLocalInventoryFeed();
    assert.equal(local.rows.length, 0);
    assert.equal(
      (await buildGoogleMerchantFeed({ citySlug: "danang" })).items.length,
      0,
    );
  });
  it("serves one combined feed per language through new and existing URLs", async () => {
    for (const p of products) {
      p.nameRu = `Цветы ${p.sku}`;
      p.nameKo = `꽃 ${p.sku}`;
      p.nameZh = `鲜花 ${p.sku}`;
    }
    for (const locale of locales) {
      const urls = [
        `https://sistersflowers.vn/feeds/google-merchant.xml?lang=${locale}`,
        `https://sistersflowers.vn/feeds/google-merchant.xml?city=danang&lang=${locale}`,
        `https://sistersflowers.vn/feeds/google-merchant.xml?city=all&lang=${locale}`,
      ];
      let baseline: Record<string, string>[] | undefined;
      for (const url of urls) {
        const response = await primaryXml(new Request(url));
        assert.equal(response.status, 200);
        const items = xmlItems(await response.text());
        assert.deepEqual(
          items.map((i) => i.id),
          ["SF-1-sm", "SF-3", "SF-2"],
        );
        if (baseline) assert.deepEqual(items, baseline);
        baseline = items;
        assert.equal(items[0]!.link, `https://sistersflowers.vn/${locale}/shop/sf-1?size=sm`);
        assert.equal(items[0]!.price, "450000 VND");
        assert.equal(
          items[0]!.link_template,
          `https://sistersflowers.vn/${locale}/shop/sf-1?size=sm&amp;store_code={store_code}`,
        );
        assert.equal(items[1]!.link, `https://sistersflowers.vn/${locale}/shop/sf-3?city=danang`);
        assert.equal(items[2]!.link, `https://sistersflowers.vn/${locale}/shop/sf-2?city=dalat`);
        for (const item of items) {
          assert.match(item.price!, /^\d+ VND$/);
          assert.ok(item.link_template!.includes(`/${locale}/shop/`));
          assert.ok(item.link_template!.includes("store_code={store_code}"));
        }
      }
      const tsv = tsvItems(
        await (
          await primaryTsv(
            new Request(`https://sistersflowers.vn/feeds/google-merchant.txt?lang=${locale}`),
          )
        ).text(),
      );
      assert.deepEqual(
        tsv.map((i) => [i.id, i.link, i.price]),
        baseline!.map((i) => [i.id, i.link, i.price]),
      );
      const local = await buildLocalInventoryFeed({ locale });
      assert.deepEqual(
        [...new Set(local.rows.map((r) => r.storeCode))].sort(),
        ["SF-DALAT", "SF-DANANG"],
      );
      const ids = new Set(baseline!.map((i) => i.id));
      assert.ok(local.rows.every((r) => ids.has(r.id)));
    }
  });

  it("keeps city-specific promotions and closed cities consistent in combined feeds", async () => {
    promotions = [
      {
        id: "dalat-promo",
        percentOff: 20,
        startsAt: new Date(Date.now() - 60_000),
        endsAt: new Date(Date.now() + 60_000),
        active: true,
        cityId: "city-dalat",
        categoryId: null,
        products: [{ productId: "id-SF-1" }, { productId: "id-SF-2" }],
      },
    ];
    const combined = await buildCombinedMerchantFeed({ locale: "vi" });
    const shared = combined.items.find((i) => i.id === "SF-1-sm")!;
    assert.equal(shared.link, "https://sistersflowers.vn/vi/shop/sf-1?size=sm&city=danang");
    assert.equal(shared.salePriceVnd, undefined);
    const dalatOnly = combined.items.find((i) => i.id === "SF-2")!;
    assert.equal(dalatOnly.salePriceVnd, 400000);
    assert.equal(dalatOnly.link, "https://sistersflowers.vn/vi/shop/sf-2?city=dalat");

    const local = await buildLocalInventoryFeed({ locale: "vi" });
    assert.equal(
      local.rows.find((r) => r.storeCode === "SF-DALAT" && r.id === "SF-1-sm")!.salePriceVnd,
      360000,
    );

    cities[0].status = "inactive";
    const dalat = await buildCombinedMerchantFeed({ locale: "vi" });
    assert.deepEqual(dalat.items.map((i) => i.id), ["SF-1-sm", "SF-2"]);
    assert.ok(dalat.items.every((i) => new URL(i.link).searchParams.get("city") === "dalat"));

    cities[1].status = "inactive";
    assert.equal((await buildCombinedMerchantFeed({ locale: "vi" })).items.length, 0);

    settings.enabled = false;
    cities.forEach((c) => { c.status = "open"; });
    assert.equal((await buildCombinedMerchantFeed({ locale: "vi" })).items.length, 0);
  });

});
