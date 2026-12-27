import "./test-async-storage";
import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "@/lib/db";
import { GET } from "@/app/feeds/google-product-reviews.xml/route";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = prisma as any;

describe("generated product reviews feed", () => {
  after(async () => {
    await prisma.$disconnect();
  });

  it("exports approved written reviews with exact Merchant variant identifiers", async () => {
    const restores: Array<() => void> = [];
    function stub(target: any, key: string, fn: any) {
      const original = target[key];
      target[key] = fn;
      restores.push(() => {
        target[key] = original;
      });
    }
    const cacheGlobal = globalThis as any;
    const previousCache = cacheGlobal.__incrementalCache;
    cacheGlobal.__incrementalCache = {
      generateSimpleCacheKey: async (key: string) => key,
      get: async () => null,
      set: async () => undefined,
    };

    const product = (sku: string, productType: string) => ({
      id: `id-${sku}`,
      sku,
      slug: sku.toLowerCase(),
      published: true,
      googleShopping: true,
      productType,
      price: 500000,
      priceSm: 450000,
      priceMd: 600000,
      priceLg: null,
      image: "https://sistersflowers.vn/flower.webp",
      imageFallback: "",
      nameEn: `Flowers ${sku}`,
      nameVi: `Hoa ${sku}`,
      nameRu: "",
      nameKo: "",
      nameZh: "",
      cityStock: [],
      categories: [],
      attributes: [],
      analysis: null,
    });
    const products = [product("SF-1", "bouquet"), product("SF-2", "stand")];
    const review = (
      id: string,
      p: (typeof products)[number],
      overrides = {},
    ) => ({
      id,
      stars: 2,
      body: "Цветы & упаковка <хорошо> ❤️",
      displayName: "Lan",
      locale: "ru",
      createdAt: new Date("2026-12-22T04:00:00.000Z"),
      product: p,
      ...overrides,
    });
    let query: any;
    try {
      stub(db.googleMerchantSetting, "upsert", async () => ({
        enabled: true,
        defaultLocale: "vi",
        defaultCitySlug: "danang",
        brand: "Sisters Flowers",
        googleProductCategory: "Fresh Cut Flowers",
        shippingFlatVnd: null,
      }));
      stub(db.googleMerchantSetting, "findUnique", async () => ({
        brand: "Sisters Flowers",
      }));
      stub(db.city, "findUnique", async ({ where }: any) => ({
        id: where.slug,
        slug: where.slug,
        status: "open",
      }));
      stub(db.product, "findMany", async () => products);
      stub(db.promotion, "findMany", async () => []);
      stub(db.productReview, "findMany", async (args: any) => {
        query = args;
        return [
          review("r1", products[0]!),
          review("r2", products[1]!, { displayName: null, locale: "vi" }),
          review("r3", product("SF-NOT-IN-SHOPPING", "stand")),
          review("bad-rating", products[0]!, { stars: 0 }),
          review("empty", products[0]!, { body: "  " }),
        ];
      });

      const response = await GET();
      const xml = await response.text();
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("X-Product-Review-Count"), "3");
      assert.deepEqual(query.where, {
        status: "approved",
        product: { published: true },
      });
      const reviews = [...xml.matchAll(/<review>([\s\S]*?)<\/review>/g)].map(
        (m) => m[1]!,
      );
      assert.equal(reviews.length, 3);
      assert.deepEqual(
        [...reviews[0]!.matchAll(/<offer_id>(.*?)<\/offer_id>/g)].map(
          (m) => m[1],
        ),
        ["SF-1-sm", "SF-1-md"],
      );
      assert.match(reviews[0]!, /<item_group_id>SF-1<\/item_group_id>/);
      assert.match(reviews[1]!, /<offer_id>SF-2<\/offer_id>/);
      assert.doesNotMatch(reviews[2]!, /<offer_ids>/);
      assert.match(reviews[0]!, /<review_language>ru<\/review_language>/);
      assert.ok(
        reviews[0]!.includes(
          "<content>Цветы &amp; упаковка &lt;хорошо&gt; ❤️</content>",
        ),
      );
      assert.match(reviews[0]!, /<overall min="1" max="5">2<\/overall>/);
      assert.match(
        reviews[0]!,
        /<review_timestamp>2026-12-22T04:00:00.000Z<\/review_timestamp>/,
      );
      assert.match(reviews[1]!, /<name is_anonymous="true">Anonymous<\/name>/);
      assert.doesNotMatch(xml, /<review_country>|is_verified_purchase/);
    } finally {
      for (const restore of restores.reverse()) restore();
      if (previousCache === undefined) delete cacheGlobal.__incrementalCache;
      else cacheGlobal.__incrementalCache = previousCache;
    }
  });
});
