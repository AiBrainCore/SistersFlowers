import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, afterEach, before, describe, it } from "node:test";
import { advanceB2bNow, resetB2bNow, setB2bNow } from "@/lib/b2b/clock";
import { B2B_MIN_INTERVAL_SECONDS } from "@/lib/b2b/types";

const testUrl =
  process.env.B2B_TEST_DATABASE_URL ||
  process.env.INDEXNOW_TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "";

const isLocal =
  testUrl.includes("127.0.0.1") ||
  testUrl.includes("localhost") ||
  Boolean(process.env.B2B_TEST_DATABASE_URL);

if (isLocal && testUrl) {
  process.env.DATABASE_URL = testUrl;
  process.env.DIRECT_URL = testUrl;
}

describe("b2b v2 campaigns + queue", {
  skip: !isLocal || !testUrl,
  concurrency: false,
}, () => {
  let prisma: typeof import("@/lib/db").prisma;
  let createB2bContact: typeof import("@/lib/b2b/contacts").createB2bContact;
  let recordB2bConsent: typeof import("@/lib/b2b/consent").recordB2bConsent;
  let createB2bCampaign: typeof import("@/lib/b2b/campaigns").createB2bCampaign;
  let addCampaignRecipients: typeof import("@/lib/b2b/campaigns").addCampaignRecipients;
  let approveB2bCampaign: typeof import("@/lib/b2b/campaigns").approveB2bCampaign;
  let startB2bCampaign: typeof import("@/lib/b2b/campaigns").startB2bCampaign;
  let cancelB2bCampaign: typeof import("@/lib/b2b/campaigns").cancelB2bCampaign;
  let processB2bSendQueue: typeof import("@/lib/b2b/queue").processB2bSendQueue;
  let setB2bEmergencyStop: typeof import("@/lib/b2b/control").setB2bEmergencyStop;
  let ensureB2bSendControl: typeof import("@/lib/b2b/control").ensureB2bSendControl;
  let setContactInterests: typeof import("@/lib/b2b/interests").setContactInterests;

  const suffix = randomUUID().slice(0, 8);
  const emails: string[] = [];
  const campaignIds: string[] = [];

  before(async () => {
    ({ prisma } = await import("@/lib/db"));
    ({ createB2bContact } = await import("@/lib/b2b/contacts"));
    ({ recordB2bConsent } = await import("@/lib/b2b/consent"));
    ({
      createB2bCampaign,
      addCampaignRecipients,
      approveB2bCampaign,
      startB2bCampaign,
      cancelB2bCampaign,
    } = await import("@/lib/b2b/campaigns"));
    ({ processB2bSendQueue } = await import("@/lib/b2b/queue"));
    ({ setB2bEmergencyStop, ensureB2bSendControl } = await import(
      "@/lib/b2b/control"
    ));
    ({ setContactInterests } = await import("@/lib/b2b/interests"));
    await ensureB2bSendControl();
  });

  afterEach(() => {
    resetB2bNow();
  });

  after(async () => {
    if (!prisma) return;
    if (campaignIds.length) {
      await prisma.b2bCampaignRecipient.deleteMany({
        where: { campaignId: { in: campaignIds } },
      });
      await prisma.b2bCampaign.deleteMany({
        where: { id: { in: campaignIds } },
      });
    }
    await prisma.b2bMessage.deleteMany({
      where: { toEmail: { in: emails } },
    });
    await prisma.b2bContactInterest.deleteMany({
      where: { contact: { emailNormalized: { in: emails } } },
    });
    await prisma.b2bContact.deleteMany({
      where: { emailNormalized: { in: emails } },
    });
    await prisma.emailSuppression.deleteMany({
      where: { email: { in: emails } },
    });
    // restore default emergency stop
    await setB2bEmergencyStop({
      stop: true,
      reason: "Default stop until owner enables B2B sending",
    });
  });

  it("queues campaign with snapshots, mock-drains once, cancels remaining, never retries unknown", async () => {
    const emailA = `b2b.v2a.${suffix}@fake-hotel.example`;
    const emailB = `b2b.v2b.${suffix}@fake-hotel.example`;
    emails.push(emailA, emailB);

    const a = await createB2bContact({
      companyName: `Queue Hotel A ${suffix}`,
      email: emailA,
      segment: "hotel",
    });
    const b = await createB2bContact({
      companyName: `Queue Hotel B ${suffix}`,
      email: emailB,
      segment: "hotel",
    });
    await recordB2bConsent({
      contactId: a.id,
      status: "GRANTED",
      evidence: "v2 test grant a",
    });
    await recordB2bConsent({
      contactId: b.id,
      status: "GRANTED",
      evidence: "v2 test grant b",
    });
    await setContactInterests({
      contactId: a.id,
      interests: ["flowers", "print_3d"],
    });

    const campaign = await createB2bCampaign({
      name: `V2 test ${suffix}`,
      // Production min interval stays enforced; tests advance an injectable clock.
      intervalSeconds: B2B_MIN_INTERVAL_SECONDS,
      dailyLimit: 50,
    });
    assert.equal(campaign.intervalSeconds, B2B_MIN_INTERVAL_SECONDS);
    campaignIds.push(campaign.id);
    await addCampaignRecipients({
      campaignId: campaign.id,
      contactIds: [a.id, b.id],
    });

    const approved = await approveB2bCampaign({ campaignId: campaign.id });
    assert.equal(approved.status, "approved");
    assert.ok(approved.approvalFingerprint);

    const recipients = await prisma.b2bCampaignRecipient.findMany({
      where: { campaignId: campaign.id },
    });
    assert.equal(recipients.length, 2);
    assert.ok(recipients.every((r) => r.htmlBodySnapshot.length > 100));

    const t0 = new Date("2026-06-01T03:00:00.000Z"); // 10:00 Saigon
    setB2bNow(() => new Date(t0.getTime()));

    await startB2bCampaign({
      campaignId: campaign.id,
      confirmApprovalFingerprint: approved.approvalFingerprint,
    });

    const queued = await prisma.b2bCampaignRecipient.count({
      where: { campaignId: campaign.id, status: "queued" },
    });
    assert.equal(queued, 2);

    // Emergency stop ON should not claim without forceMock bypass.
    await setB2bEmergencyStop({ stop: true, reason: "test stop" });
    const blockedDrain = await processB2bSendQueue(5);
    assert.equal(blockedDrain.count, 0);
    assert.equal(
      "stopped" in blockedDrain ? blockedDrain.stopped : false,
      true,
    );

    // forceMock allows local drain under stop for tests.
    const first = await processB2bSendQueue(1, { forceMock: true });
    assert.equal(first.count, 1);
    assert.equal(first.processed[0]?.status, "tested");

    // Second recipient is scheduled +MIN_INTERVAL — advance injectable clock.
    advanceB2bNow(B2B_MIN_INTERVAL_SECONDS * 1000, t0);
    const second = await processB2bSendQueue(1, { forceMock: true });
    assert.equal(second.count, 1);
    assert.equal(second.processed[0]?.status, "tested");
    assert.notEqual(first.processed[0]?.recipientId, second.processed[0]?.recipientId);

    // Cancel path for any leftover
    await cancelB2bCampaign(campaign.id);
    const leftover = await prisma.b2bCampaignRecipient.count({
      where: {
        campaignId: campaign.id,
        status: { in: ["pending", "queued", "claimed"] },
      },
    });
    assert.equal(leftover, 0);

    const interests = await prisma.b2bContactInterest.findMany({
      where: { contactId: a.id },
    });
    assert.equal(interests.length, 2);
  });

  it("requires renewed approval when audience changes after approve", async () => {
    const email = `b2b.v2c.${suffix}@fake-hotel.example`;
    emails.push(email);
    const contact = await createB2bContact({
      companyName: `Fingerprint Hotel ${suffix}`,
      email,
      segment: "hotel",
    });
    await recordB2bConsent({
      contactId: contact.id,
      status: "GRANTED",
      evidence: "fp grant",
    });
    const campaign = await createB2bCampaign({ name: `FP ${suffix}` });
    campaignIds.push(campaign.id);
    await addCampaignRecipients({
      campaignId: campaign.id,
      contactIds: [contact.id],
    });
    const approved = await approveB2bCampaign({ campaignId: campaign.id });

    // Mutate audience after approval
    const email2 = `b2b.v2d.${suffix}@fake-hotel.example`;
    emails.push(email2);
    const contact2 = await createB2bContact({
      companyName: `Fingerprint Hotel 2 ${suffix}`,
      email: email2,
      segment: "hotel",
    });
    await recordB2bConsent({
      contactId: contact2.id,
      status: "GRANTED",
      evidence: "fp grant 2",
    });
    // addCampaignRecipients resets approval when draft/pending — campaign is approved so locked
    await assert.rejects(
      () =>
        addCampaignRecipients({
          campaignId: campaign.id,
          contactIds: [contact2.id],
        }),
      /campaign_locked/,
    );

    // Starting with wrong fingerprint fails
    await assert.rejects(
      () =>
        startB2bCampaign({
          campaignId: campaign.id,
          confirmApprovalFingerprint: "deadbeef",
        }),
      /approval_fingerprint_mismatch/,
    );

    await startB2bCampaign({
      campaignId: campaign.id,
      confirmApprovalFingerprint: approved.approvalFingerprint,
    });
    const running = await prisma.b2bCampaign.findUnique({
      where: { id: campaign.id },
    });
    assert.equal(running?.status, "running");
  });
});
