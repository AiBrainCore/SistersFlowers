import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveAdminCityView } from "./admin-city-context";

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
});
