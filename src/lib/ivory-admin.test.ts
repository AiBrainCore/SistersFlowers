import assert from "node:assert/strict";
import test from "node:test";
import { ivoryCatalogPayload, ivoryPreview, ivoryTime } from "./ivory-admin";

test("chat list preview drops product links and stays short", () => {
  assert.equal(
    ivoryPreview("Actual Da Nang bouquets:\n• Doorway reds — ₫1,050,000\n/en/shop/hong-do?store_code=SF-DANANG\nhttps://sistersflowers.vn/en/shop"),
    "Actual Da Nang bouquets: • Doorway reds — ₫1,050,000",
  );
  assert.equal(ivoryPreview("a".repeat(200)).length, 120);
  assert.equal(ivoryPreview(null), "");
});

test("catalog payloads are recognised and times use Vietnam time", () => {
  assert.equal(ivoryCatalogPayload({ kind: "catalog", exact: [] })?.kind, "catalog");
  assert.equal(ivoryCatalogPayload({ kind: "other" }), null);
  assert.match(ivoryTime(new Date("2026-12-28T16:30:00Z"), "en", false), /23:30/);
});
