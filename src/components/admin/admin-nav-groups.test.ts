import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { en } from "@/i18n/admin/en";
import { ko } from "@/i18n/admin/ko";
import { ru } from "@/i18n/admin/ru";
import { vi } from "@/i18n/admin/vi";
import { zh } from "@/i18n/admin/zh";
import { NAV_GROUPS, linkActive, visibleNavGroups } from "./admin-nav-groups";

describe("admin navigation", () => {
  it("uses the 12 requested top-level groups and keeps direct Orders / Products links", () => {
    assert.deepEqual(NAV_GROUPS.map((group) => group.key), [
      "dashboard", "orders", "products", "customers", "ivory", "marketing",
      "finance", "delivery", "website", "reviews", "workshops", "staff",
    ]);
    assert.equal(NAV_GROUPS[1].href, "/admin/orders");
    assert.equal(NAV_GROUPS[2].href, "/admin/products");
    assert.deepEqual(NAV_GROUPS[1].items.map((item) => item.key), ["orders", "inquiries"]);
    assert.deepEqual(NAV_GROUPS[2].items.map((item) => item.key), ["products", "builderSettings", "addonsMenu"]);
    assert.deepEqual(NAV_GROUPS[5].items.map((item) => item.key), [
      "shoppingMenu", "seoMenu", "promotions", "vouchers", "b2bContacts",
    ]);
    assert.deepEqual(NAV_GROUPS[6].items.map((item) => item.key), ["payments", "invoices", "reports"]);
    assert.deepEqual(NAV_GROUPS[8].items.map((item) => item.key), ["homepageHero", "journal"]);
  });

  it("filters sections by server RBAC without exposing inquiries or finance to florists", () => {
    const florist = visibleNavGroups("florist");
    assert.deepEqual(florist.map((group) => group.key), ["dashboard", "orders", "customers"]);
    assert.deepEqual(florist[1].items.map((item) => item.key), ["orders"]);
    assert.deepEqual(visibleNavGroups("accountant").map((group) => group.key), ["finance"]);
    assert.deepEqual(visibleNavGroups("accountant")[0].items.map((item) => item.key), ["invoices"]);
    assert.equal(visibleNavGroups("owner").length, 12);
  });

  it("matches nested routes and highlights the Orders group for studio orders", () => {
    assert.equal(linkActive("/admin/orders/123/edit", "/admin/orders"), true);
    assert.equal(linkActive("/admin/studio-orders/new", "/admin/orders"), true);
    assert.equal(linkActive("/admin/seo", "/admin/shopping"), false);
    assert.equal(linkActive("/admin/orders", "/admin"), false);
  });

  it("provides every visible navigation label in five locales", () => {
    for (const dictionary of [en, vi, ru, ko, zh]) {
      for (const group of NAV_GROUPS) {
        assert.ok(dictionary.nav[group.labelKey]?.trim(), group.labelKey);
        for (const item of group.items) {
          assert.ok(dictionary.nav[item.key]?.trim(), item.key);
        }
      }
    }
  });
});
