import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "fs";
import { join } from "path";

describe("animation studio 2.0 phase A", () => {
  it("documents KEEP/REFACTOR/HIDE/ADD/DEPRECATE audit", () => {
    const doc = readFileSync(join(process.cwd(), "docs/animation-studio-2.0-audit.md"), "utf8");
    assert.match(doc, /## KEEP/);
    assert.match(doc, /## REFACTOR/);
    assert.match(doc, /## HIDE/);
    assert.match(doc, /## ADD/);
    assert.match(doc, /## DEPRECATE/);
    assert.match(doc, /Create externally/);
    assert.match(doc, /V8/);
  });

  it("keeps StudioCmsNav tabs CMS-first without pilot or compare", () => {
    const source = readFileSync(join(process.cwd(), "src/app/admin/animation/studio-cms-nav.tsx"), "utf8");
    assert.match(source, /navDashboard/);
    assert.match(source, /navProductionBible/);
    assert.equal(source.includes("/pilot"), false);
    assert.equal(source.includes("/compare"), false);
    assert.match(source, /\/admin\/animation\/media/);
  });
});

