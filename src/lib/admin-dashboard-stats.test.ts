import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveDashCity,
  resolveDashRange,
} from "./admin-dashboard-stats";

describe("dashboard filters", () => {
  it("locks city to staff scope for single-city florists", () => {
    assert.equal(resolveDashCity("dalat", "danang"), "danang");
    assert.equal(resolveDashCity("all", "dalat"), "dalat");
    assert.equal(resolveDashCity("dalat", "both"), "dalat");
    assert.equal(resolveDashCity("all", "both"), "all");
  });

  it("resolves week range to seven Saigon days", () => {
    const r = resolveDashRange({ range: "week" });
    assert.equal(r.range, "week");
    assert.ok(r.fromYmd <= r.toYmd);
    const ms = r.to.getTime() - r.from.getTime();
    assert.ok(ms >= 6 * 24 * 60 * 60 * 1000);
    assert.ok(ms < 8 * 24 * 60 * 60 * 1000);
  });

  it("resolves month range to rolling 30 Saigon days", () => {
    const r = resolveDashRange({ range: "month" });
    assert.equal(r.range, "month");
    assert.ok(r.fromYmd <= r.toYmd);
    const ms = r.to.getTime() - r.from.getTime();
    assert.ok(ms >= 29 * 24 * 60 * 60 * 1000);
    assert.ok(ms < 31 * 24 * 60 * 60 * 1000);
  });

  it("swaps inverted custom dates", () => {
    const r = resolveDashRange({
      range: "custom",
      from: "2026-12-10",
      to: "2026-12-01",
    });
    assert.equal(r.fromYmd, "2026-12-01");
    assert.equal(r.toYmd, "2026-12-10");
  });
});
