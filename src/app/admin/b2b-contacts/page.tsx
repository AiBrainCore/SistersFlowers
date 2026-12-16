import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { createB2bContactAction } from "@/app/admin/b2b-contacts/actions";
import { getAdminT } from "@/lib/admin-locale";
import { requireB2bOwner } from "@/lib/b2b/auth";
import { listB2bContacts } from "@/lib/b2b/contacts";
import { getB2bSendControl } from "@/lib/b2b/control";

export default async function AdminB2bContactsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    city?: string;
    segment?: string;
    consent?: string;
    stage?: string;
    page?: string;
    error?: string;
    saved?: string;
  }>;
}) {
  await requireB2bOwner();
  const sp = await searchParams;
  const { t } = await getAdminT();
  const b = t.b2bContacts;
  const control = await getB2bSendControl();
  const page = Number(sp.page || "1") || 1;
  const list = await listB2bContacts({
    q: sp.q,
    citySlug: sp.city,
    segment: sp.segment,
    consentStatus: sp.consent,
    stage: sp.stage,
    page,
  });

  return (
    <AdminShell title={b.title} section="b2bContacts">
      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 720, lineHeight: 1.7 }}>
        {b.intro}
      </p>

      {control.emergencyStop ? (
        <p style={{ color: "#8b3a3a", marginTop: 12, maxWidth: 720 }}>
          {b.emergencyStopOn}
          {control.emergencyStopReason
            ? ` — ${control.emergencyStopReason}`
            : ""}
        </p>
      ) : null}

      {sp.error ? (
        <p style={{ color: "#8b3a3a", marginTop: 12 }}>{b.createError}</p>
      ) : null}

      <div
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          marginTop: 16,
          marginBottom: 16,
        }}
      >
        <Link className="admin-btn" href="/admin/b2b-contacts/import">
          {b.importCsv}
        </Link>
        <Link className="admin-btn" href="/admin/b2b-contacts/export">
          {b.exportCsv}
        </Link>
        <Link className="admin-btn" href="/admin/b2b-contacts/campaigns">
          {b.campaigns}
        </Link>
        <Link className="admin-btn" href="/admin/b2b-contacts/analytics">
          {b.analytics}
        </Link>
      </div>

      <form method="get" className="admin-card" style={{ marginBottom: 20 }}>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{b.search}</span>
            <input name="q" defaultValue={sp.q || ""} />
          </label>
          <label className="admin-field">
            <span>{b.filterCity}</span>
            <select name="city" defaultValue={sp.city || ""}>
              <option value="">{b.all}</option>
              <option value="danang">{b.cityDanang}</option>
              <option value="dalat">{b.cityDalat}</option>
              <option value="__empty">{b.cityUnknown}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.filterSegment}</span>
            <select name="segment" defaultValue={sp.segment || ""}>
              <option value="">{b.all}</option>
              <option value="hotel">{b.segmentHotel}</option>
              <option value="apartment">{b.segmentApartment}</option>
              <option value="restaurant">{b.segmentRestaurant}</option>
              <option value="cafe">{b.segmentCafe}</option>
              <option value="other">{b.segmentOther}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.filterConsent}</span>
            <select name="consent" defaultValue={sp.consent || ""}>
              <option value="">{b.all}</option>
              <option value="UNKNOWN">{b.consentUnknown}</option>
              <option value="GRANTED">{b.consentGranted}</option>
              <option value="REVOKED">{b.consentRevoked}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.filterStage}</span>
            <select name="stage" defaultValue={sp.stage || ""}>
              <option value="">{b.all}</option>
              <option value="new">{b.stageNew}</option>
              <option value="contacted">{b.stageContacted}</option>
              <option value="talking">{b.stageTalking}</option>
              <option value="customer">{b.stageCustomer}</option>
              <option value="archived">{b.stageArchived}</option>
            </select>
          </label>
        </div>
        <button type="submit" className="admin-btn" style={{ marginTop: 12 }}>
          {b.search}
        </button>
      </form>

      <form
        action={createB2bContactAction}
        className="admin-card"
        style={{ maxWidth: 860, marginBottom: 24 }}
      >
        <strong style={{ display: "block", marginBottom: 12 }}>{b.addNew}</strong>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{b.companyName}</span>
            <input name="companyName" required />
          </label>
          <label className="admin-field">
            <span>{b.email}</span>
            <input name="email" type="email" required />
          </label>
          <label className="admin-field">
            <span>{b.contactName}</span>
            <input name="contactName" />
          </label>
          <label className="admin-field">
            <span>{b.department}</span>
            <input name="department" />
          </label>
          <label className="admin-field">
            <span>{b.segment}</span>
            <select name="segment" defaultValue="hotel">
              <option value="hotel">{b.segmentHotel}</option>
              <option value="apartment">{b.segmentApartment}</option>
              <option value="restaurant">{b.segmentRestaurant}</option>
              <option value="cafe">{b.segmentCafe}</option>
              <option value="other">{b.segmentOther}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.city}</span>
            <select name="citySlug" defaultValue="">
              <option value="">{b.cityUnknown}</option>
              <option value="danang">{b.cityDanang}</option>
              <option value="dalat">{b.cityDalat}</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.sourceUrl}</span>
            <input name="sourceUrl" placeholder="https://" />
          </label>
          <label className="admin-field">
            <span>{b.notes}</span>
            <input name="notes" />
          </label>
        </div>
        <label
          className="admin-field"
          style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}
        >
          <input type="checkbox" name="firstScreening" />
          <span>{b.firstScreening}</span>
        </label>
        <button type="submit" className="admin-btn admin-btn-primary" style={{ marginTop: 12 }}>
          {b.save}
        </button>
      </form>

      {list.rows.length === 0 ? (
        <p>{b.noContacts}</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>{b.companyName}</th>
                <th>{b.email}</th>
                <th>{b.segment}</th>
                <th>{b.city}</th>
                <th>{b.consent}</th>
                <th>{b.stage}</th>
                <th>{b.lastSent}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.companyName}</td>
                  <td>{row.email}</td>
                  <td>{row.segment}</td>
                  <td>{row.citySlug || b.cityUnknown}</td>
                  <td>{row.consentStatus}</td>
                  <td>{row.stage}</td>
                  <td>
                    {row.lastMessageAt
                      ? new Date(row.lastMessageAt).toISOString().slice(0, 10)
                      : "—"}
                  </td>
                  <td>
                    <Link href={`/admin/b2b-contacts/${row.id}`}>{b.open}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p style={{ marginTop: 12, fontSize: 13, opacity: 0.7 }}>
        {b.page} {list.page} · {list.total} {b.rows}
        {list.page > 1 ? (
          <>
            {" · "}
            <Link href={`/admin/b2b-contacts?page=${list.page - 1}`}>Prev</Link>
          </>
        ) : null}
        {list.page * list.pageSize < list.total ? (
          <>
            {" · "}
            <Link href={`/admin/b2b-contacts?page=${list.page + 1}`}>Next</Link>
          </>
        ) : null}
      </p>
    </AdminShell>
  );
}
