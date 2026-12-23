import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";
import { ivoryChannelStatus } from "@/features/ivory/channels";

export default async function AdminIvoryPage() {
  const staff = await requireStaff({ minRole: "manager" });
  const { t } = await getAdminT();
  const channels = ivoryChannelStatus();
  const conversations = await prisma.ivoryConversation.findMany({
    where: ivoryConversationWhereForCityScope(staff.cityScope),
    orderBy: { lastMessageAt: "desc" },
    take: 80,
    include: {
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  return (
    <AdminShell title={t.ivory.title} section="ivory">
      <p className="mb-4 text-sm opacity-80">{t.ivory.intro}</p>
      <p className="mb-4 text-sm">
        {t.ivory.channels}: Messenger {channels.messenger ? t.ivory.on : t.ivory.off}
        {" · "}Instagram {channels.instagram ? t.ivory.on : t.ivory.off}
        {" · "}WhatsApp {channels.whatsapp ? t.ivory.on : t.ivory.off}
        {" · "}Zalo {channels.zalo ? t.ivory.on : t.ivory.off}
      </p>
      <div className="admin-card" style={{ padding: 0, overflow: "hidden" }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t.ivory.when}</th>
              <th>{t.ivory.channel}</th>
              <th>{t.ivory.city}</th>
              <th>{t.ivory.status}</th>
              <th>{t.ivory.lastMessage}</th>
            </tr>
          </thead>
          <tbody>
            {conversations.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 24, opacity: 0.7 }}>
                  {t.ivory.empty}
                </td>
              </tr>
            ) : (
              conversations.map((row) => (
                <tr key={row.id}>
                  <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                    <Link href={`/admin/ivory/${row.id}`}>
                      {row.lastMessageAt.toISOString().slice(0, 16).replace("T", " ")}
                    </Link>
                  </td>
                  <td>{row.channel}</td>
                  <td>{row.citySlug || t.ivory.unassigned}</td>
                  <td>{row.status}</td>
                  <td>{row.messages[0]?.body || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
