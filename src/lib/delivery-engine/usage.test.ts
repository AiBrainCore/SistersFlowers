import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  billableDeliveryRequests,
  validDailyRequestLimit,
} from "./settings";

describe("delivery usage limits", () => {
  it("counts only billable VIETMAP requests toward the daily limit", () => {
    assert.equal(
      billableDeliveryRequests([
        { kind: "autocomplete", okCount: 4, errorCount: 1 },
        { kind: "place", okCount: 2, errorCount: 0 },
        { kind: "autocomplete_cache", okCount: 9, errorCount: 0 },
        { kind: "route_cache", okCount: 3, errorCount: 0 },
      ]),
      7,
    );
  });

  it("accepts a daily limit from 1 to 100000", () => {
    assert.equal(validDailyRequestLimit(1500), true);
    assert.equal(validDailyRequestLimit(0), false);
    assert.equal(validDailyRequestLimit(1.5), false);
  });
});
