import assert from "node:assert/strict";
import { test } from "node:test";
import config from "../../next.config";
import { locales } from "../i18n/config";

test("legacy comparison URLs redirect directly to the matching current homepage", async () => {
  const redirects = await config.redirects?.();
  assert.ok(redirects);
  for (const locale of locales) {
    for (const legacy of ["classic", "hero-3d", "hero-preview"]) {
      assert.deepEqual(
        redirects.find((redirect) => redirect.source === `/${locale}/${legacy}`),
        {
          source: `/${locale}/${legacy}`,
          destination: `/${locale}`,
          permanent: true,
        },
      );
    }
  }
});
