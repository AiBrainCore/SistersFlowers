import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canEnableStaffPush,
  staffShouldReceiveOrderPush,
} from "./staff-push";

describe("staff push recipients", () => {
  it("notifies every active owner", () => {
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "owner", cityScope: "both", active: true },
        "dalat",
      ),
      true,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "owner", cityScope: "danang", active: true },
        "dalat",
      ),
      true,
    );
  });

  it("notifies city florists and both-scope florists", () => {
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "florist", cityScope: "dalat", active: true },
        "dalat",
      ),
      true,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "florist", cityScope: "danang", active: true },
        "dalat",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "florist", cityScope: "both", active: true },
        "danang",
      ),
      true,
    );
  });

  it("skips managers, viewers, and inactive staff", () => {
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "manager", cityScope: "both", active: true },
        "danang",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "viewer", cityScope: "both", active: true },
        "danang",
      ),
      false,
    );
    assert.equal(
      staffShouldReceiveOrderPush(
        { role: "owner", cityScope: "both", active: false },
        "danang",
      ),
      false,
    );
  });

  it("only owners and florists can enable device alerts", () => {
    assert.equal(canEnableStaffPush("owner"), true);
    assert.equal(canEnableStaffPush("florist"), true);
    assert.equal(canEnableStaffPush("manager"), false);
    assert.equal(canEnableStaffPush("viewer"), false);
  });
});
