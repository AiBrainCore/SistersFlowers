import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locales } from "@/i18n/config";
import { holidayDictionaries } from "@/i18n/holidays";
import { CITY_QUERY_SLUGS } from "@/lib/city-slugs";
import { normalizeIndexNowUrls } from "@/lib/indexnow/urls";
import {
  HOLIDAYS, activeHolidayOffer, bannerHolidays, citySafeText, fillHolidayCopy, getHoliday,
  holidayCity, holidaySitemapPaths, nextOccurrence, orderHolidayProducts, summarizeHolidayPrices, uniqueAlts,
} from "./holidays";

const jan2 = new Date("2027-01-02T14:00:00Z");
const tet = getHoliday("tet")!;

describe("holiday calendar", () => {
  it("derives 2027 dates", () => {
    assert.deepEqual(HOLIDAYS.map((h) => nextOccurrence(h, jan2).date),
      ["2027-02-06", "2027-02-14", "2027-02-15", "2027-02-20", "2027-03-08", "2027-03-14"]);
  });

  it("expires after the day ends in Vietnam", () => {
    assert.equal(nextOccurrence(tet, new Date("2027-02-06T16:59:59Z")).daysLeft, 0);
    assert.equal(nextOccurrence(tet, new Date("2027-02-06T17:00:00Z")).date, "2028-01-26");
    assert.equal(nextOccurrence(getHoliday("valentine")!, new Date("2027-03-01T00:00:00Z")).date, "2028-02-14");
    assert.equal(nextOccurrence(tet, new Date("2031-01-01T00:00:00Z")).date, null);
  });

  it("shows at most four banners in date order", () => {
    assert.deepEqual(bannerHolidays(jan2).map((o) => o.holiday.slug), ["tet", "valentine", "god-of-wealth", "womens-day"]);
    assert.deepEqual(bannerHolidays(new Date("2027-06-01T00:00:00Z")), []);
  });
});

describe("holiday pages", () => {
  it("gives both cities equal URLs and defaults to Da Nang", () => {
    assert.equal(holidayCity(undefined), "danang");
    const paths = holidaySitemapPaths();
    assert.equal(paths.filter((p) => p.endsWith("danang")).length, paths.filter((p) => p.endsWith("dalat")).length);
    const urls = normalizeIndexNowUrls(["/vi/holidays/tet", "/vi/holidays/tet?city=dalat&x=1", "/vi/holidays/nope"]);
    assert.deepEqual(urls.map((u) => new URL(u).pathname + new URL(u).search), ["/vi/holidays/tet?city=danang", "/vi/holidays/tet?city=dalat"]);
  });

  it("has unique, complete copy in every locale and city", () => {
    for (const locale of locales) {
      const copy = holidayDictionaries[locale];
      for (const key of ["title", "seoTitle", "seoDescription", "banner", "intro", "coverAlt", "collection"] as const) {
        const seen = new Set<string>();
        for (const city of CITY_QUERY_SLUGS) {
          for (const { slug } of HOLIDAYS) {
            const text = fillHolidayCopy(copy.items[slug][key], locale, city);
            assert.ok(text.trim() && !text.includes("{"), `${locale} ${slug} ${key}`);
            if (["title", "seoTitle", "seoDescription", "intro"].includes(key) || city === "danang") {
              assert.ok(!seen.has(text), `duplicate ${text}`);
              seen.add(text);
            }
            assert.equal(citySafeText(text, city, "LEAK"), text);
          }
        }
      }
    }
  });

  it("keeps distinct covers and falls back only when thin", () => {
    assert.equal(new Set(HOLIDAYS.map((h) => h.products[0])).size, HOLIDAYS.length);
    const curated = tet.products.map((slug) => ({ slug })).reverse();
    assert.equal(orderHolidayProducts(tet, [], curated)[0]!.slug, tet.products[0]);
    assert.equal(orderHolidayProducts(tet, [{ slug: "staff" }], curated)[0]!.slug, "staff");
    assert.equal(orderHolidayProducts(tet, [], [], [{ slug: "x" }]).length, 1);
  });

  it("disambiguates repeated alts", () => {
    assert.deepEqual(uniqueAlts([{ alt: "A", code: "1" }, { alt: "a", code: "2" }, { alt: "B", code: "3" }]), ["A (1)", "a (2)", "B"]);
  });

  it("reflects promotions and dated offers only when active", () => {
    assert.deepEqual(summarizeHolidayPrices([{ list: 500, price: 500 }]), { price: 500, compareAt: null, maxPercentOff: 0 });
    assert.deepEqual(summarizeHolidayPrices([{ list: 500, price: 400 }]), { price: 400, compareAt: 500, maxPercentOff: 20 });
    const label = { vi: "a", en: "a", ru: "a", ko: "a", zh: "a" };
    const withOffer = { ...tet, offer: { from: "2027-01-01", until: "2027-01-31", city: "danang" as const, label } };
    assert.equal(activeHolidayOffer(withOffer, "danang", "en", jan2), "a");
    assert.equal(activeHolidayOffer(withOffer, "dalat", "en", jan2), "");
  });
});
