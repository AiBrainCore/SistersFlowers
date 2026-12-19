import { prisma } from "@/lib/db";
import { isEmailSuppressed, suppressEmail } from "@/lib/mail/unsubscribe";
import {
  isB2bConsentStatus,
  type B2bConsentStatus,
} from "@/lib/b2b/types";
import { normalizeB2bEmail } from "@/lib/b2b/email";

export type B2bSendBlockReason =
  | "missing_contact"
  | "archived"
  | "consent_unknown"
  | "consent_revoked"
  | "email_suppressed"
  | "missing_company"
  | "invalid_email"
  | "emergency_stop";

/** Can we send B2B marketing mail to this contact right now? */
export async function evaluateB2bSendGate(contactId: string): Promise<
  | { ok: true; emailNormalized: string; companyName: string }
  | { ok: false; reason: B2bSendBlockReason }
> {
  const contact = await prisma.b2bContact.findUnique({
    where: { id: contactId },
  });
  if (!contact) return { ok: false, reason: "missing_contact" };
  if (contact.archivedAt || contact.stage === "archived") {
    return { ok: false, reason: "archived" };
  }
  if (!contact.companyName.trim()) {
    return { ok: false, reason: "missing_company" };
  }
  const emailNormalized =
    contact.emailNormalized || normalizeB2bEmail(contact.email);
  if (!emailNormalized) return { ok: false, reason: "invalid_email" };

  if (contact.consentStatus === "REVOKED") {
    return { ok: false, reason: "consent_revoked" };
  }
  if (contact.consentStatus !== "GRANTED") {
    return { ok: false, reason: "consent_unknown" };
  }
  if (await isEmailSuppressed(emailNormalized)) {
    return { ok: false, reason: "email_suppressed" };
  }
  return {
    ok: true,
    emailNormalized,
    companyName: contact.companyName.trim(),
  };
}

/**
 * Record consent. REVOKED also upserts EmailSuppression.
 * Import/edit cannot clear REVOKED — use this helper only for explicit staff marks.
 */
export async function recordB2bConsent(input: {
  contactId: string;
  status: B2bConsentStatus;
  channel?: string;
  evidence?: string;
  staffId?: string | null;
}) {
  if (!isB2bConsentStatus(input.status)) {
    throw new Error("invalid_consent_status");
  }
  const evidence = (input.evidence || "").trim();
  if (
    (input.status === "GRANTED" || input.status === "REVOKED") &&
    !evidence
  ) {
    throw new Error("consent_evidence_required");
  }

  const contact = await prisma.b2bContact.findUnique({
    where: { id: input.contactId },
  });
  if (!contact) throw new Error("missing_contact");

  if (contact.consentStatus === "REVOKED" && input.status === "UNKNOWN") {
    throw new Error("consent_revoked_sticky");
  }

  const event = await prisma.b2bConsentEvent.create({
    data: {
      contactId: input.contactId,
      status: input.status,
      channel: input.channel || "",
      evidence,
      markedByStaffId: input.staffId || null,
    },
  });

  await prisma.b2bContact.update({
    where: { id: input.contactId },
    data: {
      consentStatus: input.status,
      updatedByStaffId: input.staffId || null,
    },
  });

  if (input.status === "REVOKED") {
    await suppressEmail(contact.emailNormalized, "b2b_consent_revoked");
  }

  return event;
}
