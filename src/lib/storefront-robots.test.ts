import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

describe("storefront image robots directives", () => {
  it("keeps Search preview size and Merchant large-image directives", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    assert.match(layout, /"max-image-preview": "large"/);
    assert.match(layout, /max-image-size:large/);
  });
});
