import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locales, type Locale } from "@/i18n/config";
import {
  activeHomeHeroCampaigns, CHRISTMAS_HERO_PATH, DEFAULT_HOME_HERO_SETTINGS,
  isChristmasHeroSeason, resolveHomeHeroSlides, type HomeHeroCampaign, type HomeHeroCopy,
} from "./homepage-hero";

const now = new Date("2026-12-25T05:00:00Z");
function copy(title: string): HomeHeroCopy {
  return { kicker: title, title, body: title, cta: title, imageAlt: title };
}
function campaign(id: string, extra: Partial<HomeHeroCampaign> = {}): HomeHeroCampaign {
  return {
    id, name: id, desktopImage: "/home/occasion-birthday.jpg", mobileImage: "",
    href: "/shop?category=birthday", city: "all", active: true,
    startsAt: "", endsAt: "", position: 0,
    copy: Object.fromEntries(locales.map((locale) => [locale, copy(`${id}-${locale}`)])) as Record<Locale, HomeHeroCopy>,
    ...extra,
  };
}
const collection = [{ id: "fallback", desktopImage: "/home/occasion-birthday.jpg", href: "/en/shop", copy: copy("default") }];

describe("homepage campaign scheduling", () => {
  it("uses an inclusive start, exclusive end, explicit city scope and stable order", () => {
    const campaigns = [
      campaign("two", { position: 2 }),
      campaign("inactive", { active: false }),
      campaign("danang", { city: "danang", startsAt: now.toISOString() }),
      campaign("dalat", { city: "dalat" }),
      campaign("expired", { endsAt: now.toISOString() }),
      campaign("future", { startsAt: new Date(now.getTime() + 1).toISOString() }),
      campaign("bad-date", { startsAt: "invalid" }),
      campaign("all"),
    ];
    assert.deepEqual(activeHomeHeroCampaigns(campaigns, "danang", now).map(({ id }) => id), ["all", "danang", "two"]);
    assert.deepEqual(activeHomeHeroCampaigns(campaigns, "dalat", now).map(({ id }) => id), ["all", "dalat", "two"]);
  });

  it("selects Christmas by Vietnam dates, independently of server timezone", () => {
    assert.equal(isChristmasHeroSeason(new Date("2026-11-30T16:59:59Z")), false);
    assert.equal(isChristmasHeroSeason(new Date("2026-11-30T17:00:00Z")), true);
    assert.equal(isChristmasHeroSeason(new Date("2026-12-25T16:59:59Z")), true);
    assert.equal(isChristmasHeroSeason(new Date("2026-12-25T17:00:00Z")), false);
  });

  it("localizes the CTA and creative in every locale without duplicating Christmas", () => {
    for (const locale of locales) {
      const settings = { ...DEFAULT_HOME_HERO_SETTINGS, campaigns: [campaign("christmas", { href: `${CHRISTMAS_HERO_PATH}?city=dalat` })] };
      const slides = resolveHomeHeroSlides({ settings, city: "dalat", locale, now, collection, christmasCopy: copy("seasonal") });
      assert.deepEqual(slides.map(({ id }) => id), ["campaign:christmas", "fallback"]);
      assert.equal(slides[0].copy.title, `christmas-${locale}`);
      assert.equal(slides[0].href, `/${locale}${CHRISTMAS_HERO_PATH}?city=dalat`);
    }
  });

  it("leads with holiday banners and lets a custom campaign replace one", () => {
    const holidays = ["tet", "valentine"].map((slug) => ({
      id: `holiday:${slug}`, desktopImage: "/a.webp", href: `/en/holidays/${slug}?city=danang`, copy: copy(slug),
    }));
    const input = { settings: DEFAULT_HOME_HERO_SETTINGS, city: "danang", locale: "en" as const,
      now: new Date("2027-01-02T05:00:00Z"), collection, christmasCopy: copy("x"), holidays };
    assert.deepEqual(resolveHomeHeroSlides(input).map(({ id }) => id), ["holiday:tet", "holiday:valentine", "fallback"]);
    const settings = { ...DEFAULT_HOME_HERO_SETTINGS, campaigns: [campaign("c", { href: "/holidays/tet" })] };
    assert.deepEqual(resolveHomeHeroSlides({ ...input, settings }).map(({ id }) => id), ["campaign:c", "holiday:valentine", "fallback"]);
  });

  it("returns the original collection first after expiry; the built-in promo is optional", () => {
    const settings = {
      ...DEFAULT_HOME_HERO_SETTINGS,
      campaigns: [campaign("expired", { endsAt: now.toISOString() })],
    };
    const input = { settings, city: "danang", locale: "vi" as const, now, collection, christmasCopy: copy("seasonal") };
    const slides = resolveHomeHeroSlides(input);
    assert.deepEqual(slides.map(({ id }) => id), ["fallback", "seasonal:christmas"]);
    assert.equal(slides[1].href, `/vi${CHRISTMAS_HERO_PATH}`);
    assert.deepEqual(resolveHomeHeroSlides({ ...input, settings: { ...settings, christmasEnabled: false } }), collection);
  });
});
