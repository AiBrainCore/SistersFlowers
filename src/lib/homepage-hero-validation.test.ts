import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { locales } from "@/i18n/config";
import { adminLocales, getAdminDictionary } from "@/i18n/admin-dictionaries";
import {
  HOME_HERO_COPY_FIELDS,
  homeHeroCtaPath,
  homeHeroVietnamInput,
  parseHomeHeroCampaignForm,
  parseHomeHeroCopy,
  parseHomeHeroVietnamDate,
} from "@/lib/homepage-hero-validation";
import { canAccessPath, canAccessSection, STAFF_ROLES } from "@/lib/staff-roles";

function campaignForm() {
  const form = new FormData();
  for (const [field, value] of Object.entries({
    name: "  January  ",
    href: "/shop?occasion=birthday",
    city: "dalat",
    position: "6",
    startsAt: "2027-01-03T08:30",
    endsAt: "2027-01-04T08:30",
    active: "on",
  })) form.set(field, value);
  for (const locale of locales) {
    for (const field of HOME_HERO_COPY_FIELDS) {
      form.set(`${locale}.${field}`, field === "body" || field === "kicker" ? "" : `${locale} ${field}`);
    }
  }
  return form;
}

describe("homepage hero validation", () => {
  it("allows locale-rooted storefront links with ordinary catalog filters and anchors", () => {
    assert.equal(homeHeroCtaPath("/"), "/");
    assert.equal(homeHeroCtaPath("/shop?occasion=birthday#items"), "/shop?occasion=birthday#items");
    assert.equal(homeHeroCtaPath("/shop/hoa-hồng"), "/shop/hoa-h%E1%BB%93ng");
  });

  it("rejects external, already-localized, non-storefront and tracked destinations", () => {
    const invalid = [
      "shop", "https://sistersflowers.vn/shop", "//example.com", "/\\example.com", "/%2fexample.com",
      "/shop//example.com", "/shop/../admin", "/shop/%2E%2e/admin", "/%61dmin",
      "/en", "/vi/shop", "/ru/shop", "/ko/shop", "/zh/shop", "/api/admin", "/_next",
      "/shop?utm_source=hero", "/shop?%67clid=id", "/shop?ai_tracking_id=id", "/shop/%00",
    ];
    for (const invalidPath of invalid) assert.equal(homeHeroCtaPath(invalidPath), null, invalidPath);
  });

  it("converts Vietnam local schedules to UTC across date boundaries and back", () => {
    assert.equal(parseHomeHeroVietnamDate("2027-01-01T00:15")?.toISOString(), "2026-12-31T17:15:00.000Z");
    assert.equal(homeHeroVietnamInput("2026-12-31T17:15:09.000Z"), "2027-01-01T00:15:09");
    assert.equal(parseHomeHeroVietnamDate("2028-02-29T22:30:05")?.toISOString(), "2028-02-29T15:30:05.000Z");
    assert.equal(parseHomeHeroVietnamDate(""), null);
    for (const value of ["2027-02-29T09:00", "2027-01-01T24:00", "2027-01-01T09:00Z", "2027-01-01"]) {
      assert.equal(parseHomeHeroVietnamDate(value), undefined, value);
    }
  });

  it("checks city, order, date limits and required text in all five locales", () => {
    const form = campaignForm();
    const valid = parseHomeHeroCampaignForm(form);
    assert.equal(valid.data?.name, "January");
    assert.deepEqual(Object.keys(valid.data?.copy ?? {}), [...locales]);
    assert.equal(valid.data?.active, true);

    form.set("endsAt", "2027-01-03T08:30");
    assert.equal(parseHomeHeroCampaignForm(form).issue?.code, "scheduleInvalid");
    form.set("endsAt", "");
    assert.equal(parseHomeHeroCampaignForm(form).data?.endsAt, null);
    form.set("city", "both");
    assert.equal(parseHomeHeroCampaignForm(form).issue?.code, "campaignInvalid");
    form.set("city", "all");
    form.set("position", "-1");
    assert.equal(parseHomeHeroCampaignForm(form).issue?.code, "campaignInvalid");
    form.set("position", "0");
    form.set("ko.imageAlt", "");
    assert.deepEqual(parseHomeHeroCampaignForm(form).issue, { code: "copyInvalid", locale: "ko", field: "imageAlt" });
    form.set("ko.imageAlt", "꽃 사진");
    form.set("zh.title", "花".repeat(121));
    assert.deepEqual(parseHomeHeroCampaignForm(form).issue, { code: "copyInvalid", locale: "zh", field: "title" });
    assert.ok("issue" in parseHomeHeroCopy({ en: null }));
  });

  it("covers the editor and iframe with owner-only RBAC and all admin locales", () => {
    const english = getAdminDictionary("en").homeHero;
    for (const role of STAFF_ROLES) {
      assert.equal(canAccessSection(role, "homepageHero"), role === "owner");
      assert.equal(canAccessPath(role, "/admin/homepage-hero"), role === "owner");
      assert.equal(canAccessPath(role, "/admin/homepage-hero/preview"), role === "owner");
    }
    for (const locale of adminLocales) {
      const copy = getAdminDictionary(locale).homeHero;
      assert.deepEqual(Object.keys(copy), Object.keys(english));
      assert.deepEqual(Object.keys(copy.fields), Object.keys(english.fields));
      assert.deepEqual(Object.keys(copy.templates), Object.keys(english.templates));
    }
  });
});
