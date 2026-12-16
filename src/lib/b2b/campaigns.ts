import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { evaluateB2bSendGate } from "@/lib/b2b/consent";
import { renderB2bTemplate, getB2bTemplate } from "@/lib/b2b/templates";
import { b2bNow } from "@/lib/b2b/clock";
import {
  B2B_DEFAULT_DAILY_LIMIT,
  B2B_DEFAULT_INTERVAL_SECONDS,
  B2B_DEFAULT_TIMEZONE,
  B2B_MIN_INTERVAL_SECONDS,
  HOTEL_INTRO_TEMPLATE_KEY,
  HOTEL_INTRO_TEMPLATE_VERSION,
} from "@/lib/b2b/types";

function contentFingerprint(templateKey: string, templateVersion: number, subject: string) {
  return createHash("sha256")
    .update(`${templateKey}|${templateVersion}|${subject}`)
    .digest("hex");
}

function audienceFingerprint(contactIds: string[]) {
  return createHash("sha256")
    .update([...contactIds].sort().join(","))
    .digest("hex");
}

export async function createB2bCampaign(input: {
  name: string;
  templateKey?: string;
  templateVersion?: number;
  intervalSeconds?: number;
  dailyLimit?: number;
  segmentFilter?: string;
  notes?: string;
  staffId?: string | null;
}) {
  const templateKey = input.templateKey || HOTEL_INTRO_TEMPLATE_KEY;
  const templateVersion = input.templateVersion || HOTEL_INTRO_TEMPLATE_VERSION;
  const tpl = getB2bTemplate(templateKey, templateVersion);
  if (!tpl) throw new Error("unsupported_template");
  if (tpl.purpose !== "advertising") {
    throw new Error("template_not_for_campaign");
  }

  // Subject from a sample render (company placeholder) — real per-recipient subject uses same template subject.
  const sample = tpl.render({
    companyName: "SAMPLE",
    toEmail: "sample@fake.example",
    useCidAssets: true,
  });

  return prisma.b2bCampaign.create({
    data: {
      name: input.name.trim(),
      purpose: "advertising",
      status: "draft",
      templateKey,
      templateVersion,
      subjectSnapshot: sample.subject,
      contentFingerprint: contentFingerprint(
        templateKey,
        templateVersion,
        sample.subject,
      ),
      intervalSeconds: Math.max(
        B2B_MIN_INTERVAL_SECONDS,
        input.intervalSeconds || B2B_DEFAULT_INTERVAL_SECONDS,
      ),
      dailyLimit: Math.max(1, input.dailyLimit || B2B_DEFAULT_DAILY_LIMIT),
      timezone: B2B_DEFAULT_TIMEZONE,
      segmentFilter: input.segmentFilter?.trim() || "",
      notes: input.notes?.trim() || "",
      createdByStaffId: input.staffId || null,
      updatedByStaffId: input.staffId || null,
    },
  });
}

export async function addCampaignRecipients(input: {
  campaignId: string;
  contactIds: string[];
  staffId?: string | null;
}) {
  const campaign = await prisma.b2bCampaign.findUnique({
    where: { id: input.campaignId },
  });
  if (!campaign) throw new Error("missing_campaign");
  if (!["draft", "pending_approval"].includes(campaign.status)) {
    throw new Error("campaign_locked");
  }

  const uniqueIds = [...new Set(input.contactIds.filter(Boolean))];
  let added = 0;
  let skipped = 0;

  for (const contactId of uniqueIds) {
    const contact = await prisma.b2bContact.findUnique({
      where: { id: contactId },
    });
    if (!contact || contact.stage === "archived") {
      skipped += 1;
      continue;
    }
    try {
      await prisma.b2bCampaignRecipient.create({
        data: {
          campaignId: campaign.id,
          contactId,
          toEmailSnapshot: contact.emailNormalized || contact.email,
          companyNameSnapshot: contact.companyName,
          subjectSnapshot: campaign.subjectSnapshot,
          templateKey: campaign.templateKey,
          templateVersion: campaign.templateVersion,
          status: "pending",
          operationKey: randomUUID(),
        },
      });
      added += 1;
    } catch {
      skipped += 1;
    }
  }

  await prisma.b2bCampaign.update({
    where: { id: campaign.id },
    data: {
      status: "draft",
      audienceFingerprint: "",
      approvalFingerprint: "",
      approvedAt: null,
      updatedByStaffId: input.staffId || null,
    },
  });

  return { added, skipped };
}

async function freezeRecipientSnapshots(campaignId: string) {
  const campaign = await prisma.b2bCampaign.findUniqueOrThrow({
    where: { id: campaignId },
  });
  const recipients = await prisma.b2bCampaignRecipient.findMany({
    where: { campaignId, status: { in: ["pending", "queued"] } },
    include: { contact: true },
  });

  for (const row of recipients) {
    const companyName = row.contact.companyName.trim();
    const toEmail = row.contact.emailNormalized || row.contact.email;
    const rendered = renderB2bTemplate(
      campaign.templateKey,
      campaign.templateVersion,
      { companyName, toEmail, useCidAssets: true },
    );
    await prisma.b2bCampaignRecipient.update({
      where: { id: row.id },
      data: {
        companyNameSnapshot: companyName,
        toEmailSnapshot: toEmail,
        subjectSnapshot: rendered.subject,
        htmlBodySnapshot: rendered.html,
        textBodySnapshot: rendered.text,
        templateKey: rendered.templateKey,
        templateVersion: rendered.templateVersion,
      },
    });
  }

  return recipients.length;
}

export async function approveB2bCampaign(input: {
  campaignId: string;
  staffId?: string | null;
}) {
  const campaign = await prisma.b2bCampaign.findUnique({
    where: { id: input.campaignId },
    include: { recipients: true },
  });
  if (!campaign) throw new Error("missing_campaign");
  if (!["draft", "pending_approval"].includes(campaign.status)) {
    throw new Error("campaign_not_approvable");
  }
  if (!campaign.recipients.length) throw new Error("no_recipients");

  await freezeRecipientSnapshots(campaign.id);

  const recipients = await prisma.b2bCampaignRecipient.findMany({
    where: { campaignId: campaign.id },
  });
  const audience = audienceFingerprint(recipients.map((r) => r.contactId));
  const content = contentFingerprint(
    campaign.templateKey,
    campaign.templateVersion,
    campaign.subjectSnapshot,
  );
  const approval = createHash("sha256")
    .update(`${content}|${audience}`)
    .digest("hex");

  return prisma.b2bCampaign.update({
    where: { id: campaign.id },
    data: {
      status: "approved",
      contentFingerprint: content,
      audienceFingerprint: audience,
      approvalFingerprint: approval,
      approvedAt: new Date(),
      approvedByStaffId: input.staffId || null,
      updatedByStaffId: input.staffId || null,
    },
  });
}

/**
 * Start queue: schedule recipients in UTC with interval gaps.
 * Requires approval fingerprint still matching current audience+content.
 */
export async function startB2bCampaign(input: {
  campaignId: string;
  staffId?: string | null;
  /** Confirm fingerprint from approval UI */
  confirmApprovalFingerprint: string;
}) {
  const campaign = await prisma.b2bCampaign.findUnique({
    where: { id: input.campaignId },
    include: { recipients: true },
  });
  if (!campaign) throw new Error("missing_campaign");
  if (campaign.status !== "approved" && campaign.status !== "paused") {
    throw new Error("campaign_not_startable");
  }

  const audience = audienceFingerprint(
    campaign.recipients.map((r) => r.contactId),
  );
  const content = contentFingerprint(
    campaign.templateKey,
    campaign.templateVersion,
    campaign.subjectSnapshot,
  );
  const approval = createHash("sha256")
    .update(`${content}|${audience}`)
    .digest("hex");
  if (
    approval !== campaign.approvalFingerprint ||
    approval !== input.confirmApprovalFingerprint
  ) {
    throw new Error("approval_fingerprint_mismatch");
  }

  const pending = campaign.recipients.filter((r) =>
    ["pending", "queued"].includes(r.status),
  );
  const start = b2bNow();
  let offset = 0;
  for (const row of pending) {
    const scheduledAt = new Date(
      start.getTime() + offset * campaign.intervalSeconds * 1000,
    );
    await prisma.b2bCampaignRecipient.update({
      where: { id: row.id },
      data: { status: "queued", scheduledAt },
    });
    offset += 1;
  }

  return prisma.b2bCampaign.update({
    where: { id: campaign.id },
    data: {
      status: "running",
      startedAt: campaign.startedAt || new Date(),
      pausedAt: null,
      updatedByStaffId: input.staffId || null,
    },
  });
}

export async function pauseB2bCampaign(campaignId: string, staffId?: string | null) {
  const campaign = await prisma.b2bCampaign.findUnique({
    where: { id: campaignId },
  });
  if (!campaign || campaign.status !== "running") {
    throw new Error("campaign_not_pausable");
  }
  await prisma.b2bCampaignRecipient.updateMany({
    where: { campaignId, status: "queued" },
    data: { status: "pending", scheduledAt: null },
  });
  return prisma.b2bCampaign.update({
    where: { id: campaignId },
    data: {
      status: "paused",
      pausedAt: new Date(),
      updatedByStaffId: staffId || null,
    },
  });
}

export async function cancelB2bCampaign(campaignId: string, staffId?: string | null) {
  await prisma.b2bCampaignRecipient.updateMany({
    where: {
      campaignId,
      status: { in: ["pending", "queued", "claimed"] },
    },
    data: {
      status: "cancelled",
      scheduledAt: null,
      claimToken: null,
      leaseUntil: null,
    },
  });
  return prisma.b2bCampaign.update({
    where: { id: campaignId },
    data: {
      status: "cancelled",
      cancelledAt: new Date(),
      updatedByStaffId: staffId || null,
    },
  });
}

export async function listCampaignEligibleContactIds(filters?: {
  segment?: string;
  consentGrantedOnly?: boolean;
}) {
  const rows = await prisma.b2bContact.findMany({
    where: {
      stage: { not: "archived" },
      ...(filters?.segment ? { segment: filters.segment } : {}),
      ...(filters?.consentGrantedOnly !== false
        ? { consentStatus: "GRANTED" }
        : {}),
    },
    select: { id: true },
    orderBy: { companyName: "asc" },
  });
  // Still filter suppression/gate at queue time; listing is preliminary.
  const ok: string[] = [];
  for (const row of rows) {
    const gate = await evaluateB2bSendGate(row.id);
    if (gate.ok) ok.push(row.id);
  }
  return ok;
}
