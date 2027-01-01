import assert from "node:assert/strict";
import { it } from "node:test";
import { activeReleaseSha } from "./deploy-release";

const sha = "411ddae15b9095227c5b04d177297cf2eff21769";

it("reports the release only when the live build and marker agree", () => {
  assert.equal(activeReleaseSha("build-2", "build-2\n", `${sha}\n`), sha);
  assert.equal(activeReleaseSha("build-2", "build-1", sha), null);
  assert.equal(activeReleaseSha("build-2", null, sha), null);
  assert.equal(activeReleaseSha(null, "build-2", sha), null);
  assert.equal(activeReleaseSha("build-2", "build-2", "not-a-sha"), null);
});
