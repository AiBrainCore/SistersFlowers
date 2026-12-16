import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { getAdminT } from "@/lib/admin-locale";
import { getB2bAnalyticsSummary } from "@/lib/b2b/analytics";
import { requireB2bOwner } from "@/lib/b2b/auth";

export default async function AdminB2bAnalyticsPage() {
  await requireB2bOwner();
  const { t } = await getAdminT();
  const b = t.b2bContacts;
  const s = await getB2bAnalyticsSummary();

  return (
    <AdminShell title={b.analytics} section="b2bContacts">
      <p style={{ marginBottom: 16 }}>
        <Link href="/admin/b2b-contacts">{b.back}</Link>
      </p>
      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 720, lineHeight: 1.7 }}>
        {b.analyticsIntro}
      </p>
      <div className="admin-grid-2" style={{ marginTop: 20, maxWidth: 720 }}>
        <div className="admin-card">
          <strong>{b.contactsStat}</strong>
          <p style={{ fontSize: 28, margin: "8px 0 0" }}>{s.contacts}</p>
        </div>
        <div className="admin-card">
          <strong>{b.consentGrantedStat}</strong>
          <p style={{ fontSize: 28, margin: "8px 0 0" }}>{s.consentGranted}</p>
        </div>
        <div className="admin-card">
          <strong>{b.campaigns}</strong>
          <p style={{ fontSize: 28, margin: "8px 0 0" }}>
            {s.campaigns} ({s.campaignsRunning} running)
          </p>
        </div>
        <div className="admin-card">
          <strong>{b.acceptedStat}</strong>
          <p style={{ fontSize: 28, margin: "8px 0 0" }}>{s.accepted}</p>
        </div>
        <div className="admin-card">
          <strong>{b.blockedStat}</strong>
          <p style={{ fontSize: 28, margin: "8px 0 0" }}>{s.blocked}</p>
        </div>
        <div className="admin-card">
          <strong>{b.unknownStat}</strong>
          <p style={{ fontSize: 28, margin: "8px 0 0" }}>{s.unknown}</p>
        </div>
      </div>
    </AdminShell>
  );
}
