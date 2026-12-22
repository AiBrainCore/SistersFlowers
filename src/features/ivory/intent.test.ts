import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectIvoryIntent,
  parseIvoryBudget,
} from "./intent";
import { ivoryCopy } from "./copy";
import { verifyMetaSignature, verifyZaloSignature } from "./channels";
import { createHmac, createHash } from "node:crypto";

describe("ivory intent", () => {
  it("reads budgets and handoff in five locales", () => {
    assert.equal(parseIvoryBudget("bó khoảng 300k"), 300_000);
    assert.equal(parseIvoryBudget("budget 450.000"), 450_000);
    assert.equal(detectIvoryIntent("Cho mình gặp nhân viên"), "handoff");
    assert.equal(detectIvoryIntent("Please pass me to staff"), "handoff");
    assert.equal(detectIvoryIntent("Позовите сотрудника"), "handoff");
    assert.equal(detectIvoryIntent("직원 연결해 주세요"), "handoff");
    assert.equal(detectIvoryIntent("请转人工"), "handoff");
    assert.equal(detectIvoryIntent("Phí giao Đà Nẵng bao nhiêu?"), "delivery");
    assert.equal(detectIvoryIntent("Hello"), "greeting");
    assert.equal(detectIvoryIntent("Hoa hồng khoảng 300k"), "catalog");
  });

  it("keeps reply copy for every storefront locale", () => {
    for (const locale of ["vi", "en", "ru", "ko", "zh"] as const) {
      assert.ok(ivoryCopy[locale].greeting.includes("Ivory"));
      assert.ok(ivoryCopy[locale].delivery.includes("{base}"));
    }
  });

  it("accepts a matching Meta signature and rejects a changed body", () => {
    const body = "{\"object\":\"page\"}";
    const secret = "test-secret";
    const header =
      "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
    assert.equal(verifyMetaSignature(body, header, secret), true);
    assert.equal(verifyMetaSignature(body + " ", header, secret), false);
  });

  it("checks the Zalo OA mac against the raw body", () => {
    const rawBody = "{\"app_id\":\"app\",\"timestamp\":\"1\"}";
    const mac = createHash("sha256")
      .update("app")
      .update(rawBody)
      .update("1")
      .update("oa-secret")
      .digest("hex");
    assert.equal(
      verifyZaloSignature({
        rawBody,
        signature: `mac=${mac}`,
        appId: "app",
        secret: "oa-secret",
        timestamp: "1",
      }),
      true,
    );
  });
});
