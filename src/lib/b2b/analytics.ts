import { prisma } from "@/lib/db";

/** Lightweight campaign + contact communication analytics for admin. */
export async function getB2bAnalyticsSummary() {
  const [
    contacts,
    granted,
    revoked,
    campaigns,
    running,
    recipientGroups,
    messagesByStatus,
  ] = await Promise.all([
    prisma.b2bContact.count({ where: { stage: { not: "archived" } } }),
    prisma.b2bContact.count({ where: { consentStatus: "GRANTED" } }),
    prisma.b2bContact.count({ where: { consentStatus: "REVOKED" } }),
    prisma.b2bCampaign.count(),
    prisma.b2bCampaign.count({ where: { status: "running" } }),
    prisma.b2bCampaignRecipient.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.b2bMessage.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  const recipients: Record<string, number> = {};
  for (const row of recipientGroups) {
    recipients[row.status] = row._count._all;
  }
  const messages: Record<string, number> = {};
  for (const row of messagesByStatus) {
    messages[row.status] = row._count._all;
  }

  return {
    contacts,
    consentGranted: granted,
    consentRevoked: revoked,
    campaigns,
    campaignsRunning: running,
    recipients,
    messages,
    accepted:
      (recipients.accepted || 0) +
      (recipients.tested || 0) +
      (messages.ACCEPTED || 0) +
      (messages.TESTED || 0),
    blocked: (recipients.blocked || 0) + (messages.BLOCKED || 0),
    failed: (recipients.failed || 0) + (messages.FAILED || 0),
    unknown: (recipients.unknown || 0) + (messages.UNKNOWN || 0),
  };
}
