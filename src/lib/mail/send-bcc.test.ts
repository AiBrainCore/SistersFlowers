import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mailTeamBccEnabled, MAIL_PREVIEW_TO } from "@/lib/mail/config";

/**
 * Documents B2B disableTeamBcc contract used by sendMail.
 * Full SMTP path is covered by b2b.integration + mock adapter.
 */
describe("mail team BCC gating", () => {
  it("exposes opt-in team BCC helper used by sendMail", () => {
    const prev = process.env.MAIL_BCC_OWNERS;
    process.env.MAIL_BCC_OWNERS = "1";
    assert.equal(mailTeamBccEnabled(), true);
    assert.ok(MAIL_PREVIEW_TO.length >= 1);
    process.env.MAIL_BCC_OWNERS = "0";
    assert.equal(mailTeamBccEnabled(), false);
    process.env.MAIL_BCC_OWNERS = prev;
  });
});
