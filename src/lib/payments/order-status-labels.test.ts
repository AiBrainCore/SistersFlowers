import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shopOrderStatusLabel } from "@/lib/payments/order-status-labels";

describe("order status labels", () => {
  it("labels shop confirmed clearly", () => {
    assert.match(shopOrderStatusLabel("confirmed", "vi"), /xác nhận/i);
    assert.match(shopOrderStatusLabel("confirmed", "en"), /confirmed/i);
  });
});
