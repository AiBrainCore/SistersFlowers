import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import {
  markB2bRepliedAction,
  prepareHotelIntroAction,
  updateB2bConsentAction,
  updateB2bContactAction,
} from "@/app/admin/b2b-contacts/actions";
import { getAdminT } from "@/lib/admin-locale";
import { requireB2bOwner } from "@/lib/b2b/auth";
import { B2B_INTERESTS } from "@/lib/b2b/types";
import { isEmailSuppressed } from "@/lib/mail/unsubscribe";
import { prisma } from "@/lib/db";

export default async function AdminB2bContactDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    saved?: string;
    consent?: string;
    sent?: string;
    error?: string;
    replied?: string;
  }>;
}) {
  await requireB2bOwner();
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getAdminT();
  const b = t.b2bContacts;

  const contact = await prisma.b2bContact.findUnique({
    where: { id },
    include: {
      consentEvents: { orderBy: { createdAt: "desc" }, take: 10 },
      messages: { orderBy: { createdAt: "desc" }, take: 20 },
      interests: true,
    },
  });
  if (!contact) notFound();
  const suppressed = await isEmailSuppressed(contact.emailNormalized);
  const interestSet = new Set(contact.interests.map((i) => i.interestKey));

  return (
    <AdminShell title={contact.companyName} section="b2bContacts">
      <p style={{ marginBottom: 16 }}>
        <Link href="/admin/b2b-contacts">{b.back}</Link>
      </p>

      {sp.saved || sp.consent ? (
        <p style={{ color: "#5c6b52", marginBottom: 12 }}>{b.saved}</p>
      ) : null}
      {sp.sent === "TESTED" ? (
        <p style={{ color: "#5c6b52", marginBottom: 12 }}>{b.sendTested}</p>
      ) : null}
      {sp.sent === "ACCEPTED" ? (
        <p style={{ color: "#5c6b52", marginBottom: 12 }}>{b.sendOk}</p>
      ) : null}
      {sp.error ? (
        <p style={{ color: "#8b3a3a", marginBottom: 12 }}>{b.createError}</p>
      ) : null}
      {suppressed ? (
        <p style={{ color: "#8b3a3a", marginBottom: 12 }}>{b.suppressed}</p>
      ) : null}

      <form action={updateB2bContactAction} className="admin-card" style={{ maxWidth: 860 }}>
        <input type="hidden" name="id" value={contact.id} />
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{b.companyName}</span>
            <input name="companyName" required defaultValue={contact.companyName} />
          </label>
          <label className="admin-field">
            <span>{b.email}</span>
            <input name="email" type="email" required defaultValue={contact.email} />
          </label>
          <label className="admin-field">
            <span>{b.contactName}</span>
            <input name="contactName" defaultValue={contact.contactName} />
          </label>
          <label className="admin-field">
            <span>{b.department}</span>
            <input name="department" defaultValue={contact.department} />
          </label>
          <label className="admin-field">
            <span>{b.segment}</span>
            <select name="segment" defaultValue={contact.segment}>
              <option value="hotel">{b.segmentHotel}</option>
              <option value="apartment">{b.segmentApartment}</option>
              <option value="restaurant">{b.segmentRestaurant}</option>
              <option value="cafe">{b.segmentCafe}</option>
              <option value="other">{b.segmentOther}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.city}</span>
            <select name="citySlug" defaultValue={contact.citySlug}>
              <option value="">{b.cityUnknown}</option>
              <option value="danang">{b.cityDanang}</option>
              <option value="dalat">{b.cityDalat}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.sourceType}</span>
            <select name="sourceType" defaultValue={contact.sourceType}>
              <option value="manual">manual</option>
              <option value="csv">csv</option>
              <option value="website">website</option>
              <option value="other">other</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.sourceUrl}</span>
            <input name="sourceUrl" defaultValue={contact.sourceUrl} />
          </label>
          <label className="admin-field">
            <span>{b.stage}</span>
            <select name="stage" defaultValue={contact.stage}>
              <option value="new">{b.stageNew}</option>
              <option value="contacted">{b.stageContacted}</option>
              <option value="talking">{b.stageTalking}</option>
              <option value="customer">{b.stageCustomer}</option>
              <option value="archived">{b.stageArchived}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.notes}</span>
            <input name="notes" defaultValue={contact.notes} />
          </label>
        </div>
        <label
          className="admin-field"
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}
        >
          <input
            type="checkbox"
            name="firstScreening"
            defaultChecked={contact.firstScreening}
          />
          <span>{b.firstScreening}</span>
        </label>
        <fieldset style={{ marginTop: 12, border: 0, padding: 0 }}>
          <legend style={{ fontSize: 13, marginBottom: 6 }}>{b.interests}</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {B2B_INTERESTS.map((key) => (
              <label key={key} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13 }}>
                <input
                  type="checkbox"
                  name="interests"
                  value={key}
                  defaultChecked={interestSet.has(key)}
                />
                {key}
              </label>
            ))}
          </div>
        </fieldset>
        <p style={{ fontSize: 13, marginTop: 8 }}>
          {b.consent}: <strong>{contact.consentStatus}</strong>
        </p>
        <button type="submit" className="admin-btn admin-btn-primary" style={{ marginTop: 12 }}>
          {b.save}
        </button>
      </form>

      <form
        action={updateB2bConsentAction}
        className="admin-card"
        style={{ maxWidth: 860, marginTop: 20 }}
      >
        <input type="hidden" name="id" value={contact.id} />
        <strong style={{ display: "block", marginBottom: 12 }}>{b.markConsent}</strong>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{b.consent}</span>
            <select name="consentStatus" defaultValue={contact.consentStatus}>
              <option value="UNKNOWN">{b.consentUnknown}</option>
              <option value="GRANTED">{b.consentGranted}</option>
              <option value="REVOKED">{b.consentRevoked}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.consentChannel}</span>
            <input name="channel" defaultValue="admin" />
          </label>
          <label className="admin-field" style={{ gridColumn: "1 / -1" }}>
            <span>{b.consentEvidence}</span>
            <input name="evidence" required placeholder="Call note / written opt-in URL" />
          </label>
        </div>
        <button type="submit" className="admin-btn" style={{ marginTop: 12 }}>
          {b.markConsent}
        </button>
      </form>

      <form
        action={prepareHotelIntroAction}
        className="admin-card"
        style={{ maxWidth: 860, marginTop: 20 }}
      >
        <input type="hidden" name="contactId" value={contact.id} />
        <strong style={{ display: "block", marginBottom: 8 }}>{b.prepareLetter}</strong>
        <p style={{ fontSize: 13, opacity: 0.75, marginBottom: 12 }}>
          {b.templateHotelIntro}
          {contact.consentStatus !== "GRANTED" ? (
            <>
              <br />
              {b.consentRequired}
            </>
          ) : null}
        </p>
        <button type="submit" className="admin-btn admin-btn-primary">
          {b.prepareLetter}
        </button>
      </form>

      <div className="admin-card" style={{ maxWidth: 860, marginTop: 20 }}>
        <strong style={{ display: "block", marginBottom: 12 }}>{b.history}</strong>
        {contact.messages.length === 0 ? (
          <p style={{ fontSize: 13, opacity: 0.7 }}>—</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{b.subject}</th>
                  <th>{b.to}</th>
                  <th>Status</th>
                  <th>When</th>
                  <th>Error</th>
                </tr>
              </thead>
              <tbody>
                {contact.messages.map((m) => (
                  <tr key={m.id}>
                    <td>
                      {m.subject}
                      {m.kind === "campaign" ? " · campaign" : ""}
                      {m.repliedAt ? " · replied" : ""}
                    </td>
                    <td>{m.toEmail}</td>
                    <td>{m.status}</td>
                    <td>
                      {(m.sentAt || m.createdAt).toISOString().slice(0, 19)}Z
                    </td>
                    <td>
                      {m.errorMessage || "—"}
                      {!m.repliedAt &&
                      ["ACCEPTED", "TESTED"].includes(m.status) ? (
                        <form action={markB2bRepliedAction} style={{ display: "inline", marginLeft: 8 }}>
                          <input type="hidden" name="contactId" value={contact.id} />
                          <input type="hidden" name="messageId" value={m.id} />
                          <button type="submit" className="admin-btn" style={{ padding: "2px 8px" }}>
                            {b.markReplied}
                          </button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="admin-card" style={{ maxWidth: 860, marginTop: 20 }}>
        <strong style={{ display: "block", marginBottom: 12 }}>Consent log</strong>
        <ul style={{ fontSize: 13, lineHeight: 1.7 }}>
          {contact.consentEvents.map((e) => (
            <li key={e.id}>
              {e.createdAt.toISOString().slice(0, 19)}Z · {e.status}
              {e.channel ? ` · ${e.channel}` : ""}
              {e.evidence ? ` — ${e.evidence}` : ""}
            </li>
          ))}
        </ul>
      </div>
    </AdminShell>
  );
}
