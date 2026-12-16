import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import {
  B2B_FROM_EMAIL,
  B2B_REPLY_TO_EMAIL,
} from "@/lib/b2b/config";
import { evaluateB2bSendGate } from "@/lib/b2b/consent";
import { evaluateB2bTransportGate, getB2bSendControl } from "@/lib/b2b/control";
import { sendMail } from "@/lib/mail/send";
import { B2B_QUEUE_LEASE_MS } from "@/lib/b2b/types";

function startOfUtcDay(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

async function countSentTodayUtc(campaignId: string) {
  const since = startOfUtcDay();
  return prisma.b2bCampaignRecipient.count({
    where: {
      campaignId,
      status: { in: ["accepted", "tested", "unknown"] },
      sentAt: { gte: since },
    },
  });
}

async function claimNextRecipient(
  now: Date,
  opts?: { allowWhileEmergencyStop?: boolean },
) {
  const control = await getB2bSendControl();
  if (control.emergencyStop && !opts?.allowWhileEmergencyStop) return null;

  const running = await prisma.b2bCampaign.findMany({
    where: { status: "running" },
    select: { id: true, dailyLimit: true },
  });
  if (!running.length) return null;

  for (const campaign of running) {
    const sentToday = await countSentTodayUtc(campaign.id);
    if (sentToday >= campaign.dailyLimit) continue;

    const candidates = await prisma.b2bCampaignRecipient.findMany({
      where: {
        campaignId: campaign.id,
        OR: [
          {
            status: "queued",
            OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
          },
          {
            status: { in: ["claimed", "sending"] },
            leaseUntil: { lt: now },
          },
        ],
      },
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
      take: 15,
    });

    for (const candidate of candidates) {
      // Never auto-retry UNKNOWN / ACCEPTED / FAILED finals.
      if (["unknown", "accepted", "failed", "tested", "blocked", "cancelled"].includes(candidate.status)) {
        continue;
      }
      const token = randomUUID();
      const leaseUntil = new Date(now.getTime() + B2B_QUEUE_LEASE_MS);
      const claimed = await prisma.b2bCampaignRecipient.updateMany({
        where: {
          id: candidate.id,
          status: candidate.status,
          ...(candidate.status === "queued"
            ? {}
            : { leaseUntil: { lt: now } }),
        },
        data: {
          status: "claimed",
          claimToken: token,
          claimedAt: now,
          leaseUntil,
        },
      });
      if (claimed.count === 1) {
        return { recipientId: candidate.id, token, campaignId: campaign.id };
      }
    }
  }
  return null;
}

async function markCampaignMaybeComplete(campaignId: string) {
  const open = await prisma.b2bCampaignRecipient.count({
    where: {
      campaignId,
      status: { in: ["pending", "queued", "claimed", "sending"] },
    },
  });
  if (open === 0) {
    await prisma.b2bCampaign.updateMany({
      where: { id: campaignId, status: "running" },
      data: { status: "completed", completedAt: new Date() },
    });
  }
}

/**
 * Process up to `limit` queued campaign recipients from Postgres.
 * Atomic claim + lease; UNKNOWN never auto-retried.
 */
export async function processB2bSendQueue(
  limit = 5,
  opts?: { forceMock?: boolean },
) {
  const processed: Array<{
    recipientId: string;
    status: string;
    reason?: string;
  }> = [];

  const control = await getB2bSendControl();
  if (control.emergencyStop && !opts?.forceMock) {
    return {
      processed: [],
      count: 0,
      stopped: true as const,
      reason: "emergency_stop" as const,
    };
  }

  for (let i = 0; i < limit; i++) {
    const now = new Date();
    const claimed = await claimNextRecipient(now, {
      // Local mock drain may run under default emergency stop for tests only.
      allowWhileEmergencyStop: Boolean(opts?.forceMock),
    });
    if (!claimed) break;

    const row = await prisma.b2bCampaignRecipient.findUnique({
      where: { id: claimed.recipientId },
    });
    if (!row || row.claimToken !== claimed.token) continue;

    const transport = await evaluateB2bTransportGate({
      forceMock: opts?.forceMock,
    });
    if (!transport.ok) {
      // Leave as claimed→requeue to pending so emergency stop can resume later.
      await prisma.b2bCampaignRecipient.updateMany({
        where: { id: row.id, claimToken: claimed.token },
        data: {
          status: "queued",
          claimToken: null,
          leaseUntil: null,
          errorMessage: transport.reason,
        },
      });
      processed.push({
        recipientId: row.id,
        status: "requeued",
        reason: transport.reason,
      });
      break; // stop draining while stopped/disabled
    }

    const gate = await evaluateB2bSendGate(row.contactId);
    if (!gate.ok) {
      await prisma.b2bCampaignRecipient.updateMany({
        where: { id: row.id, claimToken: claimed.token },
        data: {
          status: "blocked",
          errorMessage: gate.reason,
          claimToken: null,
          leaseUntil: null,
        },
      });
      processed.push({
        recipientId: row.id,
        status: "blocked",
        reason: gate.reason,
      });
      await markCampaignMaybeComplete(row.campaignId);
      continue;
    }

    // Snapshot must already be frozen at approval; refuse empty bodies.
    if (!row.htmlBodySnapshot || !row.subjectSnapshot) {
      await prisma.b2bCampaignRecipient.updateMany({
        where: { id: row.id, claimToken: claimed.token },
        data: {
          status: "blocked",
          errorMessage: "missing_snapshot",
          claimToken: null,
          leaseUntil: null,
        },
      });
      processed.push({
        recipientId: row.id,
        status: "blocked",
        reason: "missing_snapshot",
      });
      continue;
    }

    await prisma.b2bCampaignRecipient.updateMany({
      where: { id: row.id, claimToken: claimed.token, status: "claimed" },
      data: { status: "sending" },
    });

    // Create immutable B2bMessage audit row linked to campaign.
    const message = await prisma.b2bMessage.create({
      data: {
        contactId: row.contactId,
        kind: "campaign",
        campaignId: row.campaignId,
        campaignRecipientId: row.id,
        toEmail: row.toEmailSnapshot,
        fromEmail: B2B_FROM_EMAIL,
        replyToEmail: B2B_REPLY_TO_EMAIL,
        subject: row.subjectSnapshot,
        htmlBody: row.htmlBodySnapshot,
        textBody: row.textBodySnapshot,
        templateKey: row.templateKey,
        templateVersion: row.templateVersion,
        status: "SENDING",
        operationKey: row.operationKey,
        previewFingerprint: "campaign-snapshot",
        confirmedAt: new Date(),
      },
    });

    if (transport.adapter === "mock") {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "tested",
            providerMessageId: `mock:${row.operationKey}`,
            messageId: message.id,
            sentAt: new Date(),
            claimToken: null,
            leaseUntil: null,
            errorMessage: null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "TESTED",
            providerMessageId: `mock:${row.operationKey}`,
            sentAt: new Date(),
          },
        }),
        prisma.b2bContact.update({
          where: { id: row.contactId },
          data: { stage: "contacted" },
        }),
      ]);
      processed.push({ recipientId: row.id, status: "tested" });
      await markCampaignMaybeComplete(row.campaignId);
      continue;
    }

    const result = await sendMail({
      to: row.toEmailSnapshot,
      subject: row.subjectSnapshot,
      html: row.htmlBodySnapshot,
      text: row.textBodySnapshot,
      from: "info",
      replyTo: B2B_REPLY_TO_EMAIL,
      transactional: false,
      disableTeamBcc: true,
      relatedType: "b2b_campaign_recipient",
      relatedId: row.id,
      eventKey: `b2b-campaign:${row.operationKey}`,
    });

    if (result.ok && !result.skipped && result.messageId) {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "accepted",
            providerMessageId: result.messageId,
            messageId: message.id,
            sentAt: new Date(),
            claimToken: null,
            leaseUntil: null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "ACCEPTED",
            providerMessageId: result.messageId,
            sentAt: new Date(),
          },
        }),
        prisma.b2bContact.update({
          where: { id: row.contactId },
          data: { stage: "contacted" },
        }),
      ]);
      processed.push({ recipientId: row.id, status: "accepted" });
    } else if (result.ok && result.skipped) {
      const status = result.reason === "unsubscribed" ? "blocked" : "unknown";
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status,
            errorMessage: result.reason,
            messageId: message.id,
            claimToken: null,
            leaseUntil: null,
            sentAt: status === "unknown" ? new Date() : null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: status === "blocked" ? "BLOCKED" : "UNKNOWN",
            errorMessage: result.reason,
          },
        }),
      ]);
      processed.push({
        recipientId: row.id,
        status,
        reason: result.reason,
      });
    } else if (!result.ok) {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "failed",
            errorMessage: result.error.slice(0, 500),
            messageId: message.id,
            claimToken: null,
            leaseUntil: null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "FAILED",
            errorMessage: result.error.slice(0, 500),
          },
        }),
      ]);
      processed.push({
        recipientId: row.id,
        status: "failed",
        reason: result.error,
      });
    } else {
      // Accepted without messageId → UNKNOWN, no auto-retry.
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "unknown",
            errorMessage: "smtp_accepted_without_message_id",
            messageId: message.id,
            sentAt: new Date(),
            claimToken: null,
            leaseUntil: null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "UNKNOWN",
            errorMessage: "smtp_accepted_without_message_id",
            sentAt: new Date(),
          },
        }),
      ]);
      processed.push({ recipientId: row.id, status: "unknown" });
    }

    await markCampaignMaybeComplete(row.campaignId);
  }

  return { processed, count: processed.length };
}
