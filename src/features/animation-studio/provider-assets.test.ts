import assert from "node:assert/strict";
import { createHmac } from "crypto";
import { afterEach, describe, it } from "node:test";

describe("provider asset delivery config", () => {
  const keys = [
    "ANIMATION_PROVIDER_ASSET_SECRET",
    "ANIMATION_PROVIDER_ASSET_ORIGIN",
    "ANIMATION_SECRETS_KEY",
    "NEXT_PUBLIC_SITE_URL",
    "MAIL_PUBLIC_SITE_URL",
  ] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

  afterEach(() => {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("derives grant secret from ANIMATION_SECRETS_KEY when dedicated secret is absent", async () => {
    delete process.env.ANIMATION_PROVIDER_ASSET_SECRET;
    process.env.ANIMATION_SECRETS_KEY = "studio-encryption-key-at-least-32-chars!!";
    const { grantSecret } = await import("./provider-assets");
    const expected = createHmac("sha256", process.env.ANIMATION_SECRETS_KEY)
      .update("animation-provider-asset-v1")
      .digest("base64url");
    assert.equal(grantSecret(), expected);
  });

  it("falls back provider origin to public site URL", async () => {
    delete process.env.ANIMATION_PROVIDER_ASSET_ORIGIN;
    process.env.NEXT_PUBLIC_SITE_URL = "https://sistersflowers.vn/";
    const { providerOrigin } = await import("./provider-assets");
    assert.equal(providerOrigin(), "https://sistersflowers.vn");
  });

  it("rejects localhost site URL as provider origin", async () => {
    delete process.env.ANIMATION_PROVIDER_ASSET_ORIGIN;
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    delete process.env.MAIL_PUBLIC_SITE_URL;
    const { providerOrigin } = await import("./provider-assets");
    assert.equal(providerOrigin(), "");
  });
});
