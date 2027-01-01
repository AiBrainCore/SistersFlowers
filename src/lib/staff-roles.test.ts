import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAccessPath,
  canAccessSection,
  canSeeFinancialDashboard,
  inquiryWhereForCityScope,
  ivoryConversationWhereForCityScope,
  orderCitySlug,
  orderMatchesCityScope,
  orderWhereForCityScope,
  roleAtLeast,
} from "./staff-roles";

describe("staff roles", () => {
  it("ranks owner above florist", () => {
    assert.equal(roleAtLeast("owner", "florist"), true);
    assert.equal(roleAtLeast("florist", "manager"), false);
    assert.equal(roleAtLeast("viewer", "viewer"), true);
  });

  it("gates shopping and staff to owners; inquiries to manager+", () => {
    assert.equal(canAccessSection("owner", "shopping"), true);
    assert.equal(canAccessSection("manager", "shopping"), false);
    assert.equal(canAccessSection("florist", "orders"), true);
    assert.equal(canAccessSection("viewer", "products"), false);
    assert.equal(canAccessSection("florist", "staff"), false);
    assert.equal(canAccessSection("florist", "inquiries"), false);
    assert.equal(canAccessSection("manager", "inquiries"), true);
    assert.equal(canAccessSection("florist", "ivory"), false);
    assert.equal(canAccessSection("manager", "ivory"), true);
    assert.equal(canAccessSection("manager", "reviews"), true);
    assert.equal(canAccessSection("florist", "reviews"), false);
    assert.equal(canAccessSection("owner", "b2bContacts"), true);
    assert.equal(canAccessSection("manager", "b2bContacts"), false);
  });

  it("denies retired card-print access for every role without affecting vouchers", () => {
    for (const role of ["viewer", "florist", "manager", "owner", "accountant"] as const) {
      assert.equal(canAccessSection(role, "cards"), false);
      assert.equal(canAccessPath(role, "/admin/cards"), false);
      assert.equal(canAccessPath(role, "/admin/cards/calibrate"), false);
    }
    assert.equal(canAccessPath("manager", "/admin/vouchers"), true);
  });

  it("hides financial dashboard from florist/viewer", () => {
    assert.equal(canSeeFinancialDashboard("florist"), false);
    assert.equal(canSeeFinancialDashboard("viewer"), false);
    assert.equal(canSeeFinancialDashboard("manager"), true);
    assert.equal(canSeeFinancialDashboard("owner"), true);
  });

  it("prefers branch city over conflicting zone", () => {
    assert.equal(
      orderCitySlug({
        zone: "studio:danang",
        branch: { city: { slug: "dalat" } },
      }),
      "dalat",
    );
    assert.equal(
      orderMatchesCityScope("danang", {
        zone: "studio:danang",
        branch: { city: { slug: "dalat" } },
      }),
      false,
    );
    assert.equal(
      orderMatchesCityScope("dalat", {
        zone: "studio:danang",
        branch: { city: { slug: "dalat" } },
      }),
      true,
    );
  });

  it("falls back to zone only when branch is absent", () => {
    assert.equal(
      orderMatchesCityScope("both", { zone: "studio:dalat" }),
      true,
    );
    assert.equal(
      orderMatchesCityScope("danang", {
        zone: "studio:danang",
      }),
      true,
    );
    assert.equal(
      orderMatchesCityScope("dalat", { zone: "pickup:dalat" }),
      true,
    );
  });

  it("scopes SQL where so branch-owned orders do not OR-match other zones", () => {
    const where = orderWhereForCityScope("dalat");
    assert.ok(where.OR);
    const zoneOnly = (where.OR as { AND?: unknown }[]).find((row) => row.AND);
    assert.ok(zoneOnly);
  });

  it("does not show unscoped inquiries to city-scoped staff", () => {
    assert.deepEqual(inquiryWhereForCityScope("dalat"), { citySlug: "dalat" });
    assert.deepEqual(inquiryWhereForCityScope("both"), {});
  });

  it("hides a waiting Ivory chat with no city from city-scoped managers", () => {
    assert.deepEqual(ivoryConversationWhereForCityScope("dalat"), {
      OR: [
        { citySlug: "dalat" },
        { citySlug: null, status: { not: "waiting_staff" } },
      ],
    });
    assert.deepEqual(ivoryConversationWhereForCityScope("both"), {});
  });
});
