import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locales } from "@/i18n/config";
import { dictionaries } from "@/i18n/dictionaries";

const studioIdentity = /studio|студи|스튜디오|工作室/i;

const shopTitle: Record<(typeof locales)[number], RegExp> = {
  vi: /shop hoa tươi/i,
  en: /flower shop/i,
  ru: /цветочный магазин/i,
  ko: /꽃집/,
  zh: /花店/,
};

describe("flower shop SEO positioning", () => {
  it("leads homepage and city catalog identity with flower-shop wording", () => {
    for (const locale of locales) {
      const d = dictionaries[locale];
      const shop = shopTitle[locale];
      assert.match(d.home.seoTitle, shop, locale);
      assert.match(d.shop.seoTitle, shop, locale);
      assert.match(d.shop.seoTitleDanang, shop, locale);
      assert.match(d.shop.seoTitleDalat, shop, locale);
      assert.match(d.shop.titleDanang, shop, locale);
      assert.match(d.shop.titleDalat, shop, locale);
      assert.match(d.footer.seo, shop, locale);
      assert.match(d.about.seoTitle, shop, locale);

      for (const text of [
        d.home.seoTitle,
        d.home.seoDescription,
        d.shop.seoTitle,
        d.shop.seoDescription,
        d.shop.seoDescriptionDanang,
        d.shop.seoDescriptionDalat,
        d.shop.titleDanang,
        d.shop.titleDalat,
        d.footer.seo,
        d.about.seoTitle,
        d.about.seoDescription,
      ]) {
        assert.equal(studioIdentity.test(text), false, `${locale}: ${text}`);
      }
    }
  });

  it("names both cities on the homepage title", () => {
    assert.match(dictionaries.vi.home.seoTitle, /Đà Nẵng/);
    assert.match(dictionaries.vi.home.seoTitle, /Đà Lạt/);
    assert.match(dictionaries.en.home.seoTitle, /Da Nang/);
    assert.match(dictionaries.en.home.seoTitle, /Da Lat/);
  });
});
