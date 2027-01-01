import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en } from "@/i18n/admin/en";
import { ko } from "@/i18n/admin/ko";
import { ru } from "@/i18n/admin/ru";
import { vi } from "@/i18n/admin/vi";
import { zh } from "@/i18n/admin/zh";
import { NAV_GROUPS, groupExpanded, hasMoreNavBelow, linkActive, visibleNavGroups } from "./admin-nav-groups";

describe("admin navigation", () => {
  it("uses the 12 requested top-level groups and keeps direct Orders / Products links", () => {
    assert.deepEqual(NAV_GROUPS.map((group) => group.key), [
      "dashboard", "orders", "products", "customers", "ivory", "marketing",
      "finance", "delivery", "website", "reviews", "workshops", "staff",
    ]);
    assert.equal(NAV_GROUPS[1].href, "/admin/orders");
    assert.equal(NAV_GROUPS[2].href, "/admin/products");
    assert.deepEqual(NAV_GROUPS[1].items.map((item) => item.key), ["inquiries"]);
    assert.deepEqual(NAV_GROUPS[2].items.map((item) => item.key), ["builderSettings", "addonsMenu"]);
    assert.deepEqual(NAV_GROUPS[5].items.map((item) => item.key), [
      "shoppingMenu", "seoMenu", "promotions", "vouchers", "b2bContacts",
    ]);
    assert.deepEqual(NAV_GROUPS[6].items.map((item) => item.key), ["payments", "invoices", "reports"]);
    assert.deepEqual(NAV_GROUPS[8].items.map((item) => item.key), ["homepageHero", "journal"]);
  });

  it("filters sections by server RBAC without exposing inquiries or finance to florists", () => {
    const florist = visibleNavGroups("florist");
    assert.deepEqual(florist.map((group) => group.key), ["dashboard", "orders", "customers"]);
    assert.deepEqual(florist[1].items.map((item) => item.key), []);
    assert.deepEqual(visibleNavGroups("accountant").map((group) => group.key), ["finance"]);
    assert.deepEqual(visibleNavGroups("accountant")[0].items.map((item) => item.key), ["invoices"]);
    assert.equal(visibleNavGroups("owner").length, 12);
    for (const role of ["owner", "manager", "florist", "viewer", "accountant"] as const) {
      for (const group of visibleNavGroups(role)) {
        assert.ok(!group.items.some((item) => item.href === group.href), `${role}: ${group.key}`);
      }
    }
  });

  it("keeps explicitly expanded groups open across navigation, including inactive routes", () => {
    const overrides = { marketing: true, finance: false };
    assert.equal(groupExpanded(overrides, "marketing", false), true);
    assert.equal(groupExpanded(overrides, "marketing", true), true);
    assert.equal(groupExpanded(overrides, "finance", true), false);
    assert.equal(groupExpanded(overrides, "website", true), true);
  });

  it("shows a scroll cue until the last nav item is reachable", () => {
    assert.equal(hasMoreNavBelow(1200, 600, 0), true);
    assert.equal(hasMoreNavBelow(1200, 600, 400), true);
    assert.equal(hasMoreNavBelow(1200, 600, 600), false);
    assert.equal(hasMoreNavBelow(500, 600, 0), false);
  });

  it("matches nested routes and highlights the Orders group for studio orders", () => {
    assert.equal(linkActive("/admin/orders/123/edit", "/admin/orders"), true);
    assert.equal(linkActive("/admin/studio-orders/new", "/admin/orders"), true);
    assert.equal(linkActive("/admin/seo", "/admin/shopping"), false);
    assert.equal(linkActive("/admin/orders", "/admin"), false);
  });

  it("provides every visible navigation label in five locales", () => {
    for (const dictionary of [en, vi, ru, ko, zh]) {
      assert.ok(dictionary.nav.scrollMore.trim());
      assert.ok(dictionary.nav.ivoryWaitingOne.replace("{count}", "1").trim());
      for (const group of NAV_GROUPS) {
        assert.ok(dictionary.nav[group.labelKey]?.trim(), group.labelKey);
        for (const item of group.items) {
          assert.ok(dictionary.nav[item.key]?.trim(), item.key);
        }
      }
    }
  });
});
