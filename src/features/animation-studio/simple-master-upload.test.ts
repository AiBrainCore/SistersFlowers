import assert from "node:assert/strict";
import { readFileSync } from "fs";
import { join } from "path";
import { describe, it } from "node:test";

describe("production import CMS simplify", () => {
  it("rethrows Next redirect errors instead of mapping to failed", () => {
    const source = readFileSync(join(process.cwd(), "src/app/admin/animation/publish-actions.ts"), "utf8");
    assert.match(source, /isRedirectError/);
    assert.match(source, /if \(isRedirectError\(error\)\) throw error/);
  });

  it("shows one approved-episode CTA and upload, not V8/V17 dual buttons", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/admin/animation/series/[id]/production-import/page.tsx"),
      "utf8",
    );
    assert.match(page, /importIvoryV17Action/);
    assert.match(page, /uploadEpisodeMasterAction/);
    assert.equal(page.includes("importIvoryV8Action"), false);
    assert.equal(page.includes("importIvoryV8Title"), false);
    assert.match(page, /advancedPackageImport/);
  });
});
