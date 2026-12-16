import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import {
  approveCampaignAction,
  cancelCampaignAction,
  pauseCampaignAction,
  startCampaignAction,
} from "@/app/admin/b2b-contacts/actions";
import { getAdminT } from "@/lib/admin-locale";
import { requireB2bOwner } from "@/lib/b2b/auth";
import { prisma } from "@/lib/db";

export default async function AdminB2bCampaignDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; approved?: string; started?: string }>;
}) {
  await requireB2bOwner();
  const { id } = await params;
  const sp = await searchParams;
  const { t } = await getAdminT();
  const b = t.b2bContacts;

  const campaign = await prisma.b2bCampaign.findUnique({
    where: { id },
    include: {
      recipients: {
        orderBy: { createdAt: "asc" },
        take: 200,
        include: { contact: { select: { companyName: true, email: true } } },
      },
    },
  });
  if (!campaign) notFound();

  const counts = campaign.recipients.reduce<Record<string, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  return (
    <AdminShell title={campaign.name} section="b2bContacts">
      <p style={{ marginBottom: 12 }}>
        <Link href="/admin/b2b-contacts/campaigns">{b.campaigns}</Link>
      </p>

      {sp.error ? (
        <p style={{ color: "#8b3a3a" }}>
          {b.sendBlocked} ({sp.error})
        </p>
      ) : null}
      {sp.approved || sp.started ? (
        <p style={{ color: "#5c6b52" }}>{b.saved}</p>
      ) : null}

      <div className="admin-card" style={{ maxWidth: 820 }}>
        <p>
          <strong>{b.statusLabel}:</strong> {campaign.status}
        </p>
        <p>
          <strong>{b.from}:</strong> info@sistersflowers.vn
        </p>
        <p>
          <strong>{b.subject}:</strong> {campaign.subjectSnapshot}
        </p>
        <p>
          <strong>{b.intervalSeconds}:</strong> {campaign.intervalSeconds} ·{" "}
          <strong>{b.dailyLimit}:</strong> {campaign.dailyLimit} · TZ{" "}
          {campaign.timezone}
        </p>
        <p style={{ fontSize: 13, opacity: 0.75 }}>
          {Object.entries(counts)
            .map(([k, v]) => `${k}=${v}`)
            .join(" · ") || "—"}
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16 }}>
        {["draft", "pending_approval"].includes(campaign.status) ? (
          <form action={approveCampaignAction}>
            <input type="hidden" name="campaignId" value={campaign.id} />
            <button type="submit" className="admin-btn admin-btn-primary">
              {b.approveCampaign}
            </button>
          </form>
        ) : null}
        {campaign.status === "approved" || campaign.status === "paused" ? (
          <form action={startCampaignAction}>
            <input type="hidden" name="campaignId" value={campaign.id} />
            <input
              type="hidden"
              name="approvalFingerprint"
              value={campaign.approvalFingerprint}
            />
            <button type="submit" className="admin-btn admin-btn-primary">
              {b.startCampaign}
            </button>
          </form>
        ) : null}
        {campaign.status === "running" ? (
          <form action={pauseCampaignAction}>
            <input type="hidden" name="campaignId" value={campaign.id} />
            <button type="submit" className="admin-btn">
              {b.pauseCampaign}
            </button>
          </form>
        ) : null}
        {!["cancelled", "completed"].includes(campaign.status) ? (
          <form action={cancelCampaignAction}>
            <input type="hidden" name="campaignId" value={campaign.id} />
            <button type="submit" className="admin-btn">
              {b.cancelCampaign}
            </button>
          </form>
        ) : null}
      </div>

      <div style={{ overflowX: "auto", marginTop: 24 }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{b.companyName}</th>
              <th>{b.email}</th>
              <th>{b.statusLabel}</th>
              <th>{b.scheduledAt}</th>
              <th>Error</th>
            </tr>
          </thead>
          <tbody>
            {campaign.recipients.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/admin/b2b-contacts/${r.contactId}`}>
                    {r.companyNameSnapshot || r.contact.companyName}
                  </Link>
                </td>
                <td>{r.toEmailSnapshot}</td>
                <td>{r.status}</td>
                <td>
                  {r.scheduledAt
                    ? r.scheduledAt.toISOString().slice(0, 19) + "Z"
                    : "—"}
                </td>
                <td>{r.errorMessage || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
