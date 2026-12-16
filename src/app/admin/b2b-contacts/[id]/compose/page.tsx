import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { sendHotelIntroAction } from "@/app/admin/b2b-contacts/actions";
import { getAdminT } from "@/lib/admin-locale";
import { requireB2bOwner } from "@/lib/b2b/auth";
import { b2bEmailSendingEnabled, b2bMailAdapter } from "@/lib/b2b/config";
import { getB2bSendControl } from "@/lib/b2b/control";
import { isEmailSuppressed } from "@/lib/mail/unsubscribe";
import { prisma } from "@/lib/db";

export default async function AdminB2bComposePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ messageId?: string; error?: string }>;
}) {
  await requireB2bOwner();
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getAdminT();
  const b = t.b2bContacts;

  const contact = await prisma.b2bContact.findUnique({ where: { id } });
  if (!contact) notFound();

  const message = sp.messageId
    ? await prisma.b2bMessage.findFirst({
        where: { id: sp.messageId, contactId: id },
      })
    : null;
  if (!message) notFound();

  const suppressed = await isEmailSuppressed(contact.emailNormalized);
  const control = await getB2bSendControl();
  const adapter = b2bMailAdapter();
  const prodEnabled = b2bEmailSendingEnabled();
  const canSend =
    message.status === "DRAFT" &&
    contact.consentStatus === "GRANTED" &&
    !suppressed &&
    !control.emergencyStop;

  return (
    <AdminShell title={b.preview} section="b2bContacts">
      <p style={{ marginBottom: 16 }}>
        <Link href={`/admin/b2b-contacts/${id}`}>{b.back}</Link>
      </p>

      {sp.error ? (
        <p style={{ color: "#8b3a3a", marginBottom: 12 }}>
          {b.sendBlocked} ({sp.error})
        </p>
      ) : null}

      <div className="admin-card" style={{ maxWidth: 720, marginBottom: 16 }}>
        <p>
          <strong>{b.from}:</strong> {message.fromEmail}
        </p>
        <p>
          <strong>{b.to}:</strong> {message.toEmail}
        </p>
        <p>
          <strong>{b.subject}:</strong> {message.subject}
        </p>
        <p style={{ fontSize: 13, opacity: 0.75, marginTop: 8 }}>
          {b.adapterLabel}: {adapter}
          {!prodEnabled ? ` · ${b.sendingDisabled}` : null}
          {control.emergencyStop ? (
            <>
              <br />
              {b.emergencyStopOn}
            </>
          ) : null}
          {contact.consentStatus !== "GRANTED" ? (
            <>
              <br />
              {b.consentRequired} ({contact.consentStatus})
            </>
          ) : null}
          {suppressed ? (
            <>
              <br />
              {b.suppressed}
            </>
          ) : null}
        </p>
      </div>

      <div
        className="admin-card"
        style={{ maxWidth: 720, padding: 0, overflow: "hidden", marginBottom: 16 }}
      >
        {/* Preview stored draft HTML (not live re-render) so confirm fingerprint matches. */}
        <iframe
          title={b.preview}
          sandbox=""
          srcDoc={message.htmlBody}
          style={{ width: "100%", minHeight: 720, border: 0, background: "#f5ebe3" }}
        />
      </div>

      {canSend ? (
        <form action={sendHotelIntroAction} className="admin-card" style={{ maxWidth: 720 }}>
          <input type="hidden" name="contactId" value={id} />
          <input type="hidden" name="messageId" value={message.id} />
          <input type="hidden" name="fingerprint" value={message.previewFingerprint} />
          <label
            className="admin-field"
            style={{ display: "flex", gap: 10, alignItems: "flex-start" }}
          >
            <input type="checkbox" name="confirm" required style={{ marginTop: 4 }} />
            <span>{b.confirmSend}</span>
          </label>
          <button
            type="submit"
            className="admin-btn admin-btn-primary"
            style={{ marginTop: 14 }}
          >
            {b.sendOne}
          </button>
        </form>
      ) : (
        <p>
          {b.statusLabel}: <strong>{message.status}</strong>
          {!canSend && message.status === "DRAFT" ? ` — ${b.sendBlocked}` : null}
        </p>
      )}
    </AdminShell>
  );
}
