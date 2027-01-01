import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

const script = readFileSync(join(process.cwd(), "scripts/deploy-production.sh"), "utf8");

describe("production deploy script", () => {
  it("refreshes live Next route types before the sidecar build", () => {
    const typegenAt = script.indexOf("npx next typegen");
    const sidecarAt = script.indexOf('export NEXT_DIST_DIR=".next.new"');
    const unsetAt = script.indexOf("unset NEXT_DIST_DIR");

    assert.ok(typegenAt > 0, "deploy must regenerate Next route types");
    assert.ok(sidecarAt > typegenAt, "typegen must run before the sidecar dist dir is set");
    assert.ok(unsetAt > 0 && unsetAt < typegenAt, "typegen must run with NEXT_DIST_DIR unset");
    assert.match(script, /rm -rf \.next\/types \.next\/dev\/types/);
    assert.match(script, /\.\/\.next\/types\/routes\.d\.ts/);
    assert.match(script, /git checkout -- tsconfig\.json/);
  });

  it("rebuilds when the live build marker does not match HEAD", () => {
    assert.match(script, /\.deploy-built-sha/);
    assert.match(script, /Live build marker .* does not match/);
    assert.match(script, /git rev-parse HEAD > \.deploy-built-sha/);
    assert.match(script, /cat \.next\/BUILD_ID > \.deploy-built-id/);
  });

  it("blocks risky migrations before npm run build can apply them", () => {
    const gateAt = script.indexOf("scripts/deploy-migration-gate.ts");
    const buildAt = script.indexOf("NODE_OPTIONS='--max-old-space-size=2048' npm run build");
    assert.ok(gateAt > 0 && gateAt < buildAt);
    assert.match(script, /node --env-file=\.env --import tsx scripts\/deploy-migration-gate\.ts/);
  });
});
