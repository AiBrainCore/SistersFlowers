import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canApproveAnimationStudio, canConfigureAnimationStudio, canUseAnimationStudio } from "./authz";
import { assertSafeDownloadUrl, isBlockedAddress } from "./download";
import { formatUsdMicros, parseUsdToMicros } from "./money";
import { createDisabledPaidProvider } from "./providers/paid";
import { redactForLog } from "./redact";
import {
  assertReconciliationTransition,
  assertTransition,
  canTransition,
} from "./state-machine";
import { signWebhook, verifyWebhookSignature } from "./webhooks";
import { canAccessPath, canAccessSection } from "@/lib/staff-roles";
import { en } from "@/i18n/admin/en";
import { vi } from "@/i18n/admin/vi";
import { ru } from "@/i18n/admin/ru";
import { ko } from "@/i18n/admin/ko";
import { zh } from "@/i18n/admin/zh";

describe("animation studio state machine", () => {
  it("allows the mock happy path and rejects illegal jumps", () => {
    assert.equal(canTransition("queued", "reserved"), true);
    assert.equal(canTransition("queued", "succeeded"), false);
    assert.equal(canTransition("awaiting_approval", "queued"), false);
    assert.throws(() => assertTransition("ambiguous", "submitting"));
    assert.throws(() => assertReconciliationTransition("ambiguous", "queued"));
    assert.doesNotThrow(() => assertReconciliationTransition("ambiguous", "submitted"));
  });
});

describe("animation studio auth", () => {
  it("limits the studio to managers and owners", () => {
    assert.equal(canUseAnimationStudio("owner"), true);
    assert.equal(canUseAnimationStudio("manager"), true);
    assert.equal(canUseAnimationStudio("florist"), false);
    assert.equal(canUseAnimationStudio("viewer"), false);
    assert.equal(canConfigureAnimationStudio("manager"), false);
    assert.equal(canApproveAnimationStudio("owner"), true);
    assert.equal(canAccessSection("florist", "animation"), false);
    assert.equal(canAccessSection("manager", "animation"), true);
    assert.equal(canAccessPath("viewer", "/admin/animation"), false);
    assert.equal(canAccessPath("owner", "/admin/animation/jobs"), true);
  });
});

describe("animation studio money", () => {
  it("keeps USD amounts in integer micros", () => {
    assert.equal(parseUsdToMicros("5.00"), BigInt(5000000));
    assert.equal(parseUsdToMicros("0.25"), BigInt(250000));
    assert.equal(formatUsdMicros(BigInt(250000)), "0.25");
  });
});

describe("animation studio security", () => {
  it("rejects private and non-https download targets", async () => {
    assert.equal(isBlockedAddress("127.0.0.1"), true);
    assert.equal(isBlockedAddress("10.0.0.4"), true);
    assert.equal(isBlockedAddress("192.168.1.9"), true);
    assert.equal(isBlockedAddress("169.254.169.254"), true);
    assert.equal(isBlockedAddress("8.8.8.8"), false);
    await assert.rejects(() => assertSafeDownloadUrl("http://example.com/a"));
    await assert.rejects(() =>
      assertSafeDownloadUrl("https://cdn.example/a", async () => ["127.0.0.1"]),
    );
    const safe = await assertSafeDownloadUrl("https://cdn.example/a", async () => ["8.8.8.8"]);
    assert.equal(safe.hostname, "cdn.example");
  });

  it("verifies webhook signatures and rejects tampering", () => {
    const body = JSON.stringify({ eventId: "evt_1" });
    const header = signWebhook("test-secret", 1_700_000_000, body);
    assert.equal(verifyWebhookSignature("test-secret", header, body, 1_700_000_010), true);
    assert.equal(verifyWebhookSignature("test-secret", header, body + " ", 1_700_000_010), false);
    assert.equal(verifyWebhookSignature("other", header, body, 1_700_000_010), false);
    assert.equal(verifyWebhookSignature("test-secret", header, body, 1_700_001_000), false);
  });

  it("redacts secrets and keeps paid providers inert", async () => {
    const redacted = redactForLog({ apiKey: "sk-live", nested: { token: "abc" }, ok: "yes" }) as {
      apiKey: string;
      nested: { token: string };
      ok: string;
    };
    assert.equal(redacted.apiKey, "[redacted]");
    assert.equal(redacted.nested.token, "[redacted]");
    assert.equal(redacted.ok, "yes");
    await assert.rejects(() => createDisabledPaidProvider("openai_video").submit({
      idempotencyKey: "paid-key-1",
      kind: "compose_episode",
      episodeId: "ep",
    }));
  });
});

describe("animation studio locales", () => {
  it("ships the same admin keys in all five locales", () => {
    const keys = Object.keys(en.animation).sort();
    for (const dict of [vi, ru, ko, zh]) {
      assert.deepEqual(Object.keys(dict.animation).sort(), keys);
      assert.equal(typeof dict.nav.animation, "string");
      assert.equal(typeof dict.nav.groupStudio, "string");
    }
    assert.equal(typeof en.nav.animation, "string");
  });
});
