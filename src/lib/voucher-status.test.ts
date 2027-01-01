import assert from "node:assert/strict";
import { it } from "node:test";
import { resolveVoucherStatus } from "./vouchers";

it("keeps issued, expired, and redeemed partner vouchers distinct", () => {
  const now = new Date("2027-01-01T00:00:00.000Z");
  assert.equal(resolveVoucherStatus("issued", null, now), "issued");
  assert.equal(
    resolveVoucherStatus("issued", new Date("2026-12-31T23:59:59.000Z"), now),
    "expired",
  );
  assert.equal(
    resolveVoucherStatus("issued", new Date("2027-01-02T00:00:00.000Z"), now),
    "issued",
  );
  assert.equal(
    resolveVoucherStatus("redeemed", new Date("2026-12-31T00:00:00.000Z"), now),
    "redeemed",
  );
});
