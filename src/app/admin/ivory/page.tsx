import Link from "next/link";
import { AdminShell } from "@/app/admin/_shell";
import { IvoryLive } from "@/components/admin/ivory-live";
import { readAdminCityView } from "@/lib/admin-city-context";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { ivoryPreview, ivoryTime } from "@/lib/ivory-admin";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";

const STATUS_ORDER: Record<string, number> = { waiting_staff: 0, staff: 1, bot: 2, closed: 3 };

export default async function AdminIvoryPage() {
  const staff = await requireStaff({ minRole: "manager" });
  const { locale, t } = await getAdminT();
  const cityView = await readAdminCityView(staff.cityScope);
  const conversations = await prisma.ivoryConversation.findMany({
    where: {
      ...ivoryConversationWhereForCityScope(staff.cityScope),
      ...(cityView === "all" ? {} : { citySlug: cityView }),
    },
    orderBy: { lastMessageAt: "desc" },
    take: 120,
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 6 },
    },
  });
  const sorted = [...conversations].sort(
    (a, b) =>
      (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
      b.lastMessageAt.getTime() - a.lastMessageAt.getTime(),
  );
  const waiting = sorted.filter((row) => row.status === "waiting_staff").length;

  const statusLabel: Record<string, string> = {
    bot: t.ivory.statusBot,
    waiting_staff: t.ivory.statusWaiting,
    staff: t.ivory.statusStaff,
    closed: t.ivory.statusClosed,
  };

  return (
    <AdminShell title={t.ivory.title} section="ivory">
      <IvoryLive />
      <p className="admin-ivory-intro">{t.ivory.intro}</p>
      {waiting ? (
        <p className="admin-ivory-waiting" role="status">
          {t.ivory.waitingCount.replace("{count}", String(waiting))}
        </p>
      ) : null}

      <div className="admin-ivory-list">
        {sorted.length === 0 ? <p className="admin-ivory-empty">{t.ivory.empty}</p> : null}
        {sorted.map((row) => {
          const lastCustomer = row.messages.find((m) => m.role === "customer");
          const preview = ivoryPreview(lastCustomer?.body || row.messages[0]?.body);
          const city =
            row.citySlug === "dalat"
              ? t.nav.cityDaLat
              : row.citySlug === "danang"
                ? t.nav.cityDaNang
                : t.ivory.unassigned;
          return (
            <Link
              key={row.id}
              href={`/admin/ivory/${row.id}`}
              className={`admin-ivory-row${row.status === "waiting_staff" ? " is-waiting" : ""}`}
            >
              <span className={`admin-ivory-status status-${row.status}`}>
                {statusLabel[row.status] || row.status}
              </span>
              <span className="admin-ivory-main">
                <span className="admin-ivory-preview">{preview || "—"}</span>
                <span className="admin-ivory-meta">
                  {city}
                  {row.channel !== "web" ? ` · ${row.channel}` : ""}
                  {" · "}
                  {row.locale.toUpperCase()}
                </span>
              </span>
              <span className="admin-ivory-time">{ivoryTime(row.lastMessageAt, locale)}</span>
            </Link>
          );
        })}
      </div>
    </AdminShell>
  );
}
