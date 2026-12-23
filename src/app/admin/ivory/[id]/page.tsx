import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";
import {
  assignIvoryCityAction,
  releaseIvoryConversationAction,
  replyIvoryConversationAction,
  takeIvoryConversationAction,
} from "../actions";

export default async function AdminIvoryThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requireStaff({ minRole: "manager" });
  const { t } = await getAdminT();
  const { id } = await params;
  const conversation = await prisma.ivoryConversation.findFirst({
    where: { id, ...ivoryConversationWhereForCityScope(staff.cityScope) },
    include: {
      messages: { orderBy: { createdAt: "asc" }, take: 120 },
    },
  });
  if (!conversation) notFound();

  return (
    <AdminShell title={t.ivory.thread} section="ivory">
      <p className="mb-3 text-sm">
        {conversation.channel} · {conversation.citySlug || t.ivory.unassigned} · {conversation.status}
      </p>
      {!conversation.citySlug && staff.cityScope === "both" ? (
        <div className="mb-4 flex flex-wrap gap-2">
          {(["danang", "dalat"] as const).map((city) => (
            <form key={city} action={assignIvoryCityAction}>
              <input type="hidden" name="id" value={conversation.id} />
              <input type="hidden" name="city" value={city} />
              <button className="admin-btn secondary" type="submit">
                {t.ivory.assignCity}: {city === "dalat" ? t.nav.cityDaLat : t.nav.cityDaNang}
              </button>
            </form>
          ))}
        </div>
      ) : null}
      <div className="mb-4 flex flex-wrap gap-2">
        <form action={takeIvoryConversationAction}>
          <input type="hidden" name="id" value={conversation.id} />
          <button className="admin-btn" type="submit">
            {t.ivory.take}
          </button>
        </form>
        <form action={releaseIvoryConversationAction}>
          <input type="hidden" name="id" value={conversation.id} />
          <button className="admin-btn secondary" type="submit">
            {t.ivory.release}
          </button>
        </form>
      </div>
      <div className="admin-card" style={{ display: "grid", gap: 12 }}>
        {conversation.messages.map((message) => (
          <p key={message.id} style={{ margin: 0 }}>
            <strong>{message.role}</strong>
            <br />
            {message.body}
          </p>
        ))}
      </div>
      <form action={replyIvoryConversationAction} className="admin-card" style={{ marginTop: 16 }}>
        <input type="hidden" name="id" value={conversation.id} />
        <label>
          {t.ivory.reply}
          <textarea name="body" rows={4} maxLength={1000} required style={{ width: "100%" }} />
        </label>
        <button className="admin-btn" type="submit">
          {t.ivory.send}
        </button>
      </form>
    </AdminShell>
  );
}
