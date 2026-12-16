import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import {
  createCampaignAction,
  drainB2bQueueAction,
  setEmergencyStopAction,
} from "@/app/admin/b2b-contacts/actions";
import { getAdminT } from "@/lib/admin-locale";
import { requireB2bOwner } from "@/lib/b2b/auth";
import { getB2bSendControl } from "@/lib/b2b/control";
import { prisma } from "@/lib/db";

export default async function AdminB2bCampaignsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; stop?: string }>;
}) {
  await requireB2bOwner();
  const sp = await searchParams;
  const { t } = await getAdminT();
  const b = t.b2bContacts;
  const control = await getB2bSendControl();
  const campaigns = await prisma.b2bCampaign.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { _count: { select: { recipients: true } } },
  });

  return (
    <AdminShell title={b.campaigns} section="b2bContacts">
      <p style={{ marginBottom: 12 }}>
        <Link href="/admin/b2b-contacts">{b.back}</Link>
      </p>
      <p style={{ fontSize: 14, opacity: 0.75, maxWidth: 720, lineHeight: 1.7 }}>
        {b.campaignsIntro}
      </p>

      {control.emergencyStop ? (
        <p style={{ color: "#8b3a3a", marginTop: 12 }}>{b.emergencyStopOn}</p>
      ) : (
        <p style={{ color: "#5c6b52", marginTop: 12 }}>{b.emergencyStopOff}</p>
      )}

      <form action={setEmergencyStopAction} className="admin-card" style={{ maxWidth: 720, marginTop: 16 }}>
        <input type="hidden" name="stop" value={control.emergencyStop ? "0" : "1"} />
        <label className="admin-field">
          <span>{b.emergencyStopReason}</span>
          <input
            name="reason"
            defaultValue={
              control.emergencyStop
                ? ""
                : "Owner paused all B2B sending"
            }
          />
        </label>
        <button type="submit" className="admin-btn" style={{ marginTop: 12 }}>
          {control.emergencyStop ? b.clearEmergencyStop : b.setEmergencyStop}
        </button>
      </form>

      <form action={createCampaignAction} className="admin-card" style={{ maxWidth: 720, marginTop: 20 }}>
        <strong style={{ display: "block", marginBottom: 12 }}>{b.createCampaign}</strong>
        <div className="admin-grid-2">
          <label className="admin-field">
            <span>{b.campaignName}</span>
            <input name="name" required placeholder="Hotel intro batch" />
          </label>
          <label className="admin-field">
            <span>{b.segmentFilter}</span>
            <select name="segmentFilter" defaultValue="hotel">
              <option value="">{b.all}</option>
              <option value="hotel">{b.segmentHotel}</option>
              <option value="resort">resort</option>
              <option value="restaurant">{b.segmentRestaurant}</option>
              <option value="cafe">{b.segmentCafe}</option>
              <option value="corporate">corporate</option>
            </select>
          </label>
          <label className="admin-field">
            <span>{b.intervalSeconds}</span>
            <input
              name="intervalSeconds"
              type="number"
              min={30}
              defaultValue={120}
              title="Minimum 30 seconds (production safety)"
            />
          </label>
          <label className="admin-field">
            <span>{b.dailyLimit}</span>
            <input name="dailyLimit" type="number" min={1} defaultValue={40} />
          </label>
        </div>
        <p style={{ fontSize: 13, opacity: 0.7, marginTop: 8 }}>{b.campaignAudienceHint}</p>
        <button type="submit" className="admin-btn admin-btn-primary" style={{ marginTop: 12 }}>
          {b.createCampaign}
        </button>
      </form>

      <form action={drainB2bQueueAction} style={{ marginTop: 16 }}>
        <button type="submit" className="admin-btn">
          {b.drainQueueMock}
        </button>
      </form>

      {sp.error ? (
        <p style={{ color: "#8b3a3a", marginTop: 12 }}>{b.createError}</p>
      ) : null}

      <div style={{ overflowX: "auto", marginTop: 24 }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{b.campaignName}</th>
              <th>{b.statusLabel}</th>
              <th>{b.recipients}</th>
              <th>{b.templateHotelIntro}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {campaigns.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>{c.status}</td>
                <td>{c._count.recipients}</td>
                <td>
                  {c.templateKey} v{c.templateVersion}
                </td>
                <td>
                  <Link href={`/admin/b2b-contacts/campaigns/${c.id}`}>{b.open}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
