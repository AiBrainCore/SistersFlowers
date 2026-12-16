import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { sendHotelIntroAction } from "@/app/admin/b2b-contacts/actions";
import { getAdminT } from "@/lib/admin-locale";
import { b2bEmailSendingEnabled, b2bMailAdapter } from "@/lib/b2b/config";
import { renderHotelIntroVi } from "@/lib/b2b/template-hotel-intro";
import { prisma } from "@/lib/db";

export default async function AdminB2bComposePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ messageId?: string; error?: string }>;
}) {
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

  // Admin preview uses https assets (no data: URLs); send path uses CID.
  const preview = renderHotelIntroVi({
    companyName: contact.companyName,
    toEmail: message.toEmail,
    useCidAssets: false,
  });

  const adapter = b2bMailAdapter();
  const prodEnabled = b2bEmailSendingEnabled();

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
          Adapter: {adapter}
          {!prodEnabled ? ` · ${b.sendingDisabled}` : null}
          {contact.consentStatus !== "GRANTED" ? (
            <>
              <br />
              {b.consentRequired} (now: {contact.consentStatus})
            </>
          ) : null}
        </p>
      </div>

      <div
        className="admin-card"
        style={{ maxWidth: 720, padding: 0, overflow: "hidden", marginBottom: 16 }}
      >
        <iframe
          title={b.preview}
          sandbox=""
          srcDoc={preview.html}
          style={{ width: "100%", minHeight: 720, border: 0, background: "#f5ebe3" }}
        />
      </div>

      {message.status === "DRAFT" ? (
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
          Status: <strong>{message.status}</strong>
        </p>
      )}
    </AdminShell>
  );
}
