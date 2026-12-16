import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { b2bNow } from "@/lib/b2b/clock";
import {
  B2B_FROM_EMAIL,
  B2B_REPLY_TO_EMAIL,
  b2bGlobalDailyLimit,
} from "@/lib/b2b/config";
import { evaluateB2bSendGate } from "@/lib/b2b/consent";
import { evaluateB2bTransportGate, getB2bSendControl } from "@/lib/b2b/control";
import { sendMail } from "@/lib/mail/send";
import { startOfDaySaigon, ymdInSaigon } from "@/lib/saigon-date";
import { B2B_QUEUE_LEASE_MS } from "@/lib/b2b/types";

function saigonDayBounds(now: Date) {
  const ymd = ymdInSaigon(now);
  const start = startOfDaySaigon(ymd);
  // Asia/Saigon has no DST — midnight+24h is the exclusive end bound.
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  return { ymd, start, end };
}

async function countSentTodaySaigon(now: Date, campaignId?: string) {
  const { start, end } = saigonDayBounds(now);
  return prisma.b2bCampaignRecipient.count({
    where: {
      ...(campaignId ? { campaignId } : {}),
      status: { in: ["accepted", "tested", "unknown"] },
      sentAt: { gte: start, lt: end },
    },
  });
}

async function reclaimExpiredSendingAsUnknown(now: Date) {
  // Crash during/after SMTP with uncertain outcome → UNKNOWN, never auto-retry.
  const expired = await prisma.b2bCampaignRecipient.findMany({
    where: {
      status: "sending",
      leaseUntil: { lt: now },
    },
    take: 50,
  });
  for (const row of expired) {
    await prisma.$transaction([
      prisma.b2bCampaignRecipient.updateMany({
        where: { id: row.id, status: "sending", leaseUntil: { lt: now } },
        data: {
          status: "unknown",
          errorMessage: "lease_expired_during_send_manual_review",
          claimToken: null,
          leaseUntil: null,
          sentAt: row.sentAt || now,
        },
      }),
      ...(row.messageId
        ? [
            prisma.b2bMessage.updateMany({
              where: { id: row.messageId, status: "SENDING" },
              data: {
                status: "UNKNOWN",
                errorMessage: "lease_expired_during_send_manual_review",
                sentAt: now,
              },
            }),
          ]
        : []),
    ]);
  }
}

async function claimNextRecipient(
  now: Date,
  opts?: { allowWhileEmergencyStop?: boolean },
) {
  const control = await getB2bSendControl();
  if (control.emergencyStop && !opts?.allowWhileEmergencyStop) return null;

  const globalSent = await countSentTodaySaigon(now);
  if (globalSent >= b2bGlobalDailyLimit()) return null;

  const running = await prisma.b2bCampaign.findMany({
    where: { status: "running" },
    select: { id: true, dailyLimit: true },
  });
  if (!running.length) return null;

  for (const campaign of running) {
    const sentToday = await countSentTodaySaigon(now, campaign.id);
    if (sentToday >= campaign.dailyLimit) continue;

    const candidates = await prisma.b2bCampaignRecipient.findMany({
      where: {
        campaignId: campaign.id,
        OR: [
          {
            status: "queued",
            OR: [{ scheduledAt: null }, { scheduledAt: { lte: now } }],
          },
          // Only re-claim "claimed" (pre-SMTP). Never re-claim "sending".
          {
            status: "claimed",
            leaseUntil: { lt: now },
          },
        ],
      },
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }],
      take: 15,
    });

    for (const candidate of candidates) {
      if (
        ["unknown", "accepted", "failed", "tested", "blocked", "cancelled", "sending"].includes(
          candidate.status,
        )
      ) {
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
      data: { status: "completed", completedAt: b2bNow() },
    });
  }
}

/**
 * Process up to `limit` queued campaign recipients from Postgres.
 * Atomic claim + lease; UNKNOWN / lease-expired-during-send never auto-retried.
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

  const now0 = b2bNow();
  await reclaimExpiredSendingAsUnknown(now0);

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
    const now = b2bNow();
    if ((await countSentTodaySaigon(now)) >= b2bGlobalDailyLimit()) {
      processed.push({
        recipientId: "",
        status: "global_daily_limit",
        reason: "global_daily_limit",
      });
      break;
    }

    const claimed = await claimNextRecipient(now, {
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
      break;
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
        confirmedAt: now,
      },
    });

    // Final gates immediately before transport (TOCTOU + emergency stop).
    const control2 = await getB2bSendControl();
    if (control2.emergencyStop && !opts?.forceMock) {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "queued",
            errorMessage: "emergency_stop_pre_smtp",
            claimToken: null,
            leaseUntil: null,
            messageId: message.id,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "BLOCKED",
            errorMessage: "emergency_stop_pre_smtp",
          },
        }),
      ]);
      processed.push({
        recipientId: row.id,
        status: "requeued",
        reason: "emergency_stop_pre_smtp",
      });
      break;
    }

    const gate2 = await evaluateB2bSendGate(row.contactId);
    if (!gate2.ok) {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "blocked",
            errorMessage: gate2.reason,
            claimToken: null,
            leaseUntil: null,
            messageId: message.id,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: { status: "BLOCKED", errorMessage: gate2.reason },
        }),
      ]);
      processed.push({
        recipientId: row.id,
        status: "blocked",
        reason: gate2.reason,
      });
      await markCampaignMaybeComplete(row.campaignId);
      continue;
    }

    if (transport.adapter === "mock") {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "tested",
            providerMessageId: `mock:${row.operationKey}`,
            messageId: message.id,
            sentAt: now,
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
            sentAt: now,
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

    if (result.ok && result.skipped && result.reason === "duplicate_event") {
      // SMTP may have accepted earlier; never send again.
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "unknown",
            errorMessage: "duplicate_event_manual_review",
            messageId: message.id,
            claimToken: null,
            leaseUntil: null,
            sentAt: now,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "UNKNOWN",
            errorMessage: "duplicate_event_manual_review",
            sentAt: now,
          },
        }),
      ]);
      processed.push({
        recipientId: row.id,
        status: "unknown",
        reason: "duplicate_event",
      });
      await markCampaignMaybeComplete(row.campaignId);
      continue;
    }

    if (result.ok && !result.skipped && result.messageId) {
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "accepted",
            providerMessageId: result.messageId,
            messageId: message.id,
            sentAt: now,
            claimToken: null,
            leaseUntil: null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "ACCEPTED",
            providerMessageId: result.messageId,
            sentAt: now,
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
            sentAt: status === "unknown" ? now : null,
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
      await prisma.$transaction([
        prisma.b2bCampaignRecipient.update({
          where: { id: row.id },
          data: {
            status: "unknown",
            errorMessage: "smtp_accepted_without_message_id",
            messageId: message.id,
            sentAt: now,
            claimToken: null,
            leaseUntil: null,
          },
        }),
        prisma.b2bMessage.update({
          where: { id: message.id },
          data: {
            status: "UNKNOWN",
            errorMessage: "smtp_accepted_without_message_id",
            sentAt: now,
          },
        }),
      ]);
      processed.push({ recipientId: row.id, status: "unknown" });
    }

    await markCampaignMaybeComplete(row.campaignId);
  }

  return { processed, count: processed.filter((p) => p.recipientId).length };
}
