import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";

const testUrl =
  process.env.B2B_TEST_DATABASE_URL ||
  process.env.INDEXNOW_TEST_DATABASE_URL ||
  "";

if (testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("b2b send + consent integration", {
  skip: !testUrl,
  concurrency: false,
}, () => {
  let prisma: typeof import("@/lib/db").prisma;
  let createB2bContact: typeof import("@/lib/b2b/contacts").createB2bContact;
  let recordB2bConsent: typeof import("@/lib/b2b/consent").recordB2bConsent;
  let createHotelIntroDraft: typeof import("@/lib/b2b/send").createHotelIntroDraft;
  let sendB2bDraftMessage: typeof import("@/lib/b2b/send").sendB2bDraftMessage;
  let suppressEmail: typeof import("@/lib/mail/unsubscribe").suppressEmail;
  let commitB2bCsvImport: typeof import("@/lib/b2b/contacts").commitB2bCsvImport;

  const suffix = randomUUID().slice(0, 8);
  const emails: string[] = [];

  before(async () => {
    ({ prisma } = await import("@/lib/db"));
    ({ createB2bContact, commitB2bCsvImport } = await import("@/lib/b2b/contacts"));
    ({ recordB2bConsent } = await import("@/lib/b2b/consent"));
    ({ createHotelIntroDraft, sendB2bDraftMessage } = await import("@/lib/b2b/send"));
    ({ suppressEmail } = await import("@/lib/mail/unsubscribe"));
  });

  after(async () => {
    if (!prisma) return;
    await prisma.b2bMessage.deleteMany({
      where: { toEmail: { in: emails } },
    });
    await prisma.b2bContact.deleteMany({
      where: { emailNormalized: { in: emails } },
    });
    await prisma.emailSuppression.deleteMany({
      where: { email: { in: emails } },
    });
  });

  it("blocks send without consent, allows mock send after grant, blocks revoke + suppression, and dedupes double send", async () => {
    const email = `b2b.ok.${suffix}@fake-hotel.example`;
    emails.push(email);

    const contact = await createB2bContact({
      companyName: `Fake Hotel ${suffix}`,
      email,
      segment: "hotel",
      citySlug: "danang",
    });

    const draftBlocked = await createHotelIntroDraft({ contactId: contact.id });
    const blocked = await sendB2bDraftMessage({
      messageId: draftBlocked.id,
      confirmFingerprint: draftBlocked.previewFingerprint,
      forceMock: true,
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, "consent_unknown");

    await recordB2bConsent({
      contactId: contact.id,
      status: "GRANTED",
      channel: "test",
      evidence: "integration test grant",
    });

    const draft = await createHotelIntroDraft({ contactId: contact.id });
    const first = await sendB2bDraftMessage({
      messageId: draft.id,
      confirmFingerprint: draft.previewFingerprint,
      forceMock: true,
    });
    assert.equal(first.ok, true);
    if (first.ok) assert.equal(first.message.status, "TESTED");

    const second = await sendB2bDraftMessage({
      messageId: draft.id,
      confirmFingerprint: draft.previewFingerprint,
      forceMock: true,
    });
    assert.equal(second.ok, false);
    assert.equal(second.reason, "not_draft");

    await recordB2bConsent({
      contactId: contact.id,
      status: "REVOKED",
      channel: "test",
      evidence: "integration test revoke",
    });
    const draft2 = await createHotelIntroDraft({ contactId: contact.id });
    const afterRevoke = await sendB2bDraftMessage({
      messageId: draft2.id,
      confirmFingerprint: draft2.previewFingerprint,
      forceMock: true,
    });
    assert.equal(afterRevoke.ok, false);
    assert.equal(afterRevoke.reason, "consent_revoked");
  });

  it("honors EmailSuppression even if consent was granted earlier", async () => {
    const email = `b2b.sup.${suffix}@fake-hotel.example`;
    emails.push(email);
    const contact = await createB2bContact({
      companyName: `Suppressed Hotel ${suffix}`,
      email,
      segment: "hotel",
    });
    await recordB2bConsent({
      contactId: contact.id,
      status: "GRANTED",
      evidence: "grant before suppress",
    });
    await suppressEmail(email, "unsubscribe_link");

    const draft = await createHotelIntroDraft({ contactId: contact.id });
    const result = await sendB2bDraftMessage({
      messageId: draft.id,
      confirmFingerprint: draft.previewFingerprint,
      forceMock: true,
    });
    assert.equal(result.ok, false);
    assert.equal(result.reason, "email_suppressed");
  });

  it("imports CSV once and skips duplicates on re-import", async () => {
    const email = `b2b.csv.${suffix}@fake-hotel.example`;
    emails.push(email);
    const raw =
      "Pavadinimas,El. paštas,Tipas,Kontaktas,Šaltinio tipas,Šaltinio nuoroda,Pirmoji atranka\n" +
      `CSV Hotel ${suffix},${email},hotel,Front desk,website,https://fake-csv-hotel.example,1\n`;

    const first = await commitB2bCsvImport({ raw, defaultCitySlug: "dalat" });
    assert.equal(first.imported, 1);
    const second = await commitB2bCsvImport({ raw, defaultCitySlug: "dalat" });
    assert.equal(second.imported, 0);
    assert.ok(second.preview.issues.some((i) => i.code === "exists_in_db"));
  });
});
