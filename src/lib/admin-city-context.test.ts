import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveAdminCityView } from "./admin-city-context";
import { adminCityReturnPath } from "./admin-city-path";

describe("admin city view", () => {
  it("keeps a city-scoped staff member inside their own city", () => {
    assert.equal(resolveAdminCityView("dalat", "danang"), "dalat");
    assert.equal(resolveAdminCityView("danang", "all"), "danang");
  });

  it("lets a both-scope owner switch All, Da Nang, and Da Lat", () => {
    assert.equal(resolveAdminCityView("both", "all"), "all");
    assert.equal(resolveAdminCityView("both", "danang"), "danang");
    assert.equal(resolveAdminCityView("both", "dalat"), "dalat");
    assert.equal(resolveAdminCityView("both", "hanoi"), "all");
  });

  it("returns to the same admin page and keeps All explicit", () => {
    assert.equal(
      adminCityReturnPath("/admin/orders", "?day=2026-12-24&city=danang", "all"),
      "/admin/orders?day=2026-12-24&city=all",
    );
    assert.equal(
      adminCityReturnPath("/admin", "?range=month&city=danang", "dalat"),
      "/admin?range=month&city=dalat",
    );
    assert.equal(adminCityReturnPath("/vi/shop", "", "all"), "/admin?city=all");
  });
});
