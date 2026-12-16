import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import {
  B2B_FROM_EMAIL,
  B2B_REPLY_TO_EMAIL,
} from "@/lib/b2b/config";
import { evaluateB2bTransportGate } from "@/lib/b2b/control";
import { evaluateB2bSendGate } from "@/lib/b2b/consent";
import { renderB2bTemplate } from "@/lib/b2b/templates";
import { sendMail } from "@/lib/mail/send";
import {
  HOTEL_INTRO_TEMPLATE_KEY,
  HOTEL_INTRO_TEMPLATE_VERSION,
} from "@/lib/b2b/types";

export async function createIndividualDraft(input: {
  contactId: string;
  templateKey?: string;
  templateVersion?: number;
  staffId?: string | null;
  operationKey?: string;
}) {
  const contact = await prisma.b2bContact.findUnique({
    where: { id: input.contactId },
  });
  if (!contact) throw new Error("missing_contact");
  if (!contact.companyName.trim()) throw new Error("missing_company");

  const templateKey = input.templateKey || HOTEL_INTRO_TEMPLATE_KEY;
  const templateVersion = input.templateVersion || HOTEL_INTRO_TEMPLATE_VERSION;
  const rendered = renderB2bTemplate(templateKey, templateVersion, {
    companyName: contact.companyName,
    toEmail: contact.emailNormalized || contact.email,
    useCidAssets: true,
  });

  return prisma.b2bMessage.create({
    data: {
      contactId: contact.id,
      kind: "individual",
      toEmail: contact.emailNormalized || contact.email,
      fromEmail: rendered.fromEmail,
      replyToEmail: rendered.replyToEmail,
      subject: rendered.subject,
      htmlBody: rendered.html,
      textBody: rendered.text,
      templateKey: rendered.templateKey,
      templateVersion: rendered.templateVersion,
      status: "DRAFT",
      operationKey: input.operationKey || randomUUID(),
      previewFingerprint: rendered.fingerprint,
      authorStaffId: input.staffId || null,
    },
  });
}

/** @deprecated alias — keep V1 action imports working */
export const createHotelIntroDraft = createIndividualDraft;

/**
 * Confirm + send one recipient (individual path).
 * Atomic DRAFT → SENDING via updateMany; mock adapter never opens SMTP.
 */
export async function sendB2bDraftMessage(input: {
  messageId: string;
  confirmFingerprint: string;
  staffId?: string | null;
  forceMock?: boolean;
}) {
  const existing = await prisma.b2bMessage.findUnique({
    where: { id: input.messageId },
  });
  if (!existing) throw new Error("missing_message");
  if (existing.status !== "DRAFT") {
    return { ok: false as const, reason: "not_draft" as const, message: existing };
  }
  if (
    !input.confirmFingerprint ||
    input.confirmFingerprint !== existing.previewFingerprint
  ) {
    return {
      ok: false as const,
      reason: "fingerprint_mismatch" as const,
      message: existing,
    };
  }

  const transport = await evaluateB2bTransportGate({
    forceMock: input.forceMock,
  });
  if (!transport.ok) {
    return {
      ok: false as const,
      reason: transport.reason,
      message: existing,
    };
  }

  const gate = await evaluateB2bSendGate(existing.contactId);
  if (!gate.ok) {
    const blocked = await prisma.b2bMessage.update({
      where: { id: existing.id },
      data: {
        status: "BLOCKED",
        errorMessage: gate.reason,
        confirmedAt: new Date(),
      },
    });
    return { ok: false as const, reason: gate.reason, message: blocked };
  }

  const rendered = renderB2bTemplate(
    existing.templateKey,
    existing.templateVersion,
    {
      companyName: gate.companyName,
      toEmail: gate.emailNormalized,
      useCidAssets: true,
    },
  );
  if (rendered.fingerprint !== existing.previewFingerprint) {
    return {
      ok: false as const,
      reason: "content_changed" as const,
      message: existing,
    };
  }

  const claimed = await prisma.b2bMessage.updateMany({
    where: { id: existing.id, status: "DRAFT" },
    data: {
      status: "SENDING",
      confirmedAt: new Date(),
      htmlBody: rendered.html,
      textBody: rendered.text,
      subject: rendered.subject,
      toEmail: gate.emailNormalized,
      fromEmail: B2B_FROM_EMAIL,
      replyToEmail: B2B_REPLY_TO_EMAIL,
      authorStaffId: input.staffId || existing.authorStaffId,
    },
  });
  if (claimed.count !== 1) {
    const again = await prisma.b2bMessage.findUnique({
      where: { id: existing.id },
    });
    return {
      ok: false as const,
      reason: "already_sending" as const,
      message: again || existing,
    };
  }

  // Re-check consent/suppression after claim (TOCTOU).
  const gate2 = await evaluateB2bSendGate(existing.contactId);
  if (!gate2.ok) {
    const blocked = await prisma.b2bMessage.update({
      where: { id: existing.id },
      data: {
        status: "BLOCKED",
        errorMessage: gate2.reason,
      },
    });
    return { ok: false as const, reason: gate2.reason, message: blocked };
  }

  if (transport.adapter === "mock") {
    const tested = await prisma.b2bMessage.update({
      where: { id: existing.id },
      data: {
        status: "TESTED",
        providerMessageId: `mock:${existing.operationKey}`,
        sentAt: new Date(),
        errorMessage: null,
      },
    });
    await prisma.b2bContact.update({
      where: { id: existing.contactId },
      data: {
        stage: "contacted",
        updatedByStaffId: input.staffId || null,
      },
    });
    return { ok: true as const, message: tested, adapter: "mock" as const };
  }

  const result = await sendMail({
    to: gate2.emailNormalized,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    from: "info",
    replyTo: B2B_REPLY_TO_EMAIL,
    transactional: false,
    disableTeamBcc: true,
    relatedType: "b2b_message",
    relatedId: existing.id,
    eventKey: `b2b:${existing.operationKey}`,
  });

  if (result.ok && result.skipped) {
    const status =
      result.reason === "unsubscribed" ? "BLOCKED" : "UNKNOWN";
    const message = await prisma.b2bMessage.update({
      where: { id: existing.id },
      data: {
        status,
        errorMessage: result.reason,
        sentAt: status === "BLOCKED" ? null : new Date(),
      },
    });
    return { ok: false as const, reason: result.reason, message };
  }

  if (!result.ok) {
    const failed = await prisma.b2bMessage.update({
      where: { id: existing.id },
      data: {
        status: "FAILED",
        errorMessage: result.error.slice(0, 500),
      },
    });
    return { ok: false as const, reason: "smtp_failed" as const, message: failed };
  }

  if (!result.messageId) {
    const unknown = await prisma.b2bMessage.update({
      where: { id: existing.id },
      data: {
        status: "UNKNOWN",
        errorMessage: "smtp_accepted_without_message_id",
        sentAt: new Date(),
      },
    });
    return { ok: true as const, message: unknown, adapter: "smtp" as const };
  }

  const accepted = await prisma.b2bMessage.update({
    where: { id: existing.id },
    data: {
      status: "ACCEPTED",
      providerMessageId: result.messageId,
      sentAt: new Date(),
      errorMessage: null,
    },
  });
  await prisma.b2bContact.update({
    where: { id: existing.contactId },
    data: {
      stage: "contacted",
      updatedByStaffId: input.staffId || null,
    },
  });
  return { ok: true as const, message: accepted, adapter: "smtp" as const };
}

export function assertHotelIntroTemplate(key: string, version: number) {
  if (key !== HOTEL_INTRO_TEMPLATE_KEY || version !== HOTEL_INTRO_TEMPLATE_VERSION) {
    throw new Error("unsupported_template");
  }
}
