import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAccessSection,
  orderMatchesCityScope,
  roleAtLeast,
} from "./staff-roles";

describe("staff roles", () => {
  it("ranks owner above florist", () => {
    assert.equal(roleAtLeast("owner", "florist"), true);
    assert.equal(roleAtLeast("florist", "manager"), false);
    assert.equal(roleAtLeast("viewer", "viewer"), true);
  });

  it("gates shopping and staff to owners", () => {
    assert.equal(canAccessSection("owner", "shopping"), true);
    assert.equal(canAccessSection("manager", "shopping"), false);
    assert.equal(canAccessSection("florist", "orders"), true);
    assert.equal(canAccessSection("viewer", "products"), false);
    assert.equal(canAccessSection("florist", "staff"), false);
    assert.equal(canAccessSection("owner", "b2bContacts"), true);
    assert.equal(canAccessSection("manager", "b2bContacts"), false);
  });

  it("matches city-scoped orders", () => {
    assert.equal(
      orderMatchesCityScope("both", { zone: "studio:dalat" }),
      true,
    );
    assert.equal(
      orderMatchesCityScope("danang", {
        zone: "studio:danang",
        branch: { city: { slug: "danang" } },
      }),
      true,
    );
    assert.equal(
      orderMatchesCityScope("danang", {
        zone: "studio:dalat",
        branch: { city: { slug: "dalat" } },
      }),
      false,
    );
    assert.equal(
      orderMatchesCityScope("dalat", { zone: "pickup:dalat" }),
      true,
    );
  });
});
