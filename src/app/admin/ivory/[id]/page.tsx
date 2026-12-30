import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { IvoryLive, IvoryScrollEnd } from "@/components/admin/ivory-live";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { ivoryCatalogPayload, ivoryTime } from "@/lib/ivory-admin";
import { staffDeliveryState } from "@/features/ivory/staff-delivery";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";
import type { IvoryProductCard } from "@/features/ivory/types";
import {
  assignIvoryCityAction,
  closeIvoryConversationAction,
  releaseIvoryConversationAction,
  replyIvoryConversationAction,
  takeIvoryConversationAction,
} from "../actions";

function Cards({ cards }: { cards: IvoryProductCard[] }) {
  return (
    <div className="admin-ivory-cards">
      {cards.map((card) => (
        <a key={`${card.slug}-${card.sizeLabel || ""}`} href={card.href} target="_blank" rel="noopener noreferrer" className="admin-ivory-card">
          {card.imageUrl ? (
            <Image src={card.imageUrl} alt="" width={44} height={44} unoptimized />
          ) : null}
          <span>
            <strong>{card.name}</strong>
            <small>
              {card.sku}
              {card.sizeLabel ? ` · ${card.sizeLabel}` : ""} · {card.priceLabel}
            </small>
          </span>
        </a>
      ))}
    </div>
  );
}

export default async function AdminIvoryThreadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const staff = await requireStaff({ minRole: "manager" });
  const { locale, t } = await getAdminT();
  const { id } = await params;
  const conversation = await prisma.ivoryConversation.findFirst({
    where: { id, ...ivoryConversationWhereForCityScope(staff.cityScope) },
    include: { messages: { orderBy: { createdAt: "asc" }, take: 200 } },
  });
  if (!conversation) notFound();

  const assigned = conversation.assignedStaffId
    ? await prisma.staffUser.findUnique({
        where: { id: conversation.assignedStaffId },
        select: { name: true },
      })
    : null;
  const statusLabel: Record<string, string> = {
    bot: t.ivory.statusBot,
    waiting_staff: t.ivory.statusWaiting,
    staff: t.ivory.statusStaff,
    closed: t.ivory.statusClosed,
  };
  const city =
    conversation.citySlug === "dalat"
      ? t.nav.cityDaLat
      : conversation.citySlug === "danang"
        ? t.nav.cityDaNang
        : t.ivory.unassigned;
  const roleLabel: Record<string, string> = {
    customer: t.ivory.roleCustomer,
    assistant: "Ivory",
    staff: t.ivory.roleStaff,
    system: "",
  };

  return (
    <AdminShell title={t.ivory.thread} section="ivory" hideCityBar>
      <IvoryLive intervalMs={5000} />
      <div className="admin-ivory-thread-bar">
        <Link href="/admin/ivory">← {t.ivory.back}</Link>
        <span className={`admin-ivory-status status-${conversation.status}`}>
          {statusLabel[conversation.status] || conversation.status}
        </span>
        <span className="admin-ivory-meta">
          {city}
          {conversation.channel !== "web" ? ` · ${conversation.channel}` : ""}
          {" · "}
          {conversation.locale.toUpperCase()}
          {assigned ? ` · ${assigned.name}` : ""}
        </span>
      </div>

      {!conversation.citySlug && staff.cityScope === "both" ? (
        <div className="admin-ivory-actions">
          {(["danang", "dalat"] as const).map((slug) => (
            <form key={slug} action={assignIvoryCityAction}>
              <input type="hidden" name="id" value={conversation.id} />
              <input type="hidden" name="city" value={slug} />
              <button className="admin-btn secondary admin-btn-sm" type="submit">
                {t.ivory.assignCity}: {slug === "dalat" ? t.nav.cityDaLat : t.nav.cityDaNang}
              </button>
            </form>
          ))}
        </div>
      ) : null}

      <div className="admin-ivory-actions">
        {conversation.status !== "staff" ? (
          <form action={takeIvoryConversationAction}>
            <input type="hidden" name="id" value={conversation.id} />
            <button className="admin-btn admin-btn-sm" type="submit">{t.ivory.take}</button>
          </form>
        ) : null}
        {conversation.status === "staff" ? (
          <form action={releaseIvoryConversationAction}>
            <input type="hidden" name="id" value={conversation.id} />
            <button className="admin-btn secondary admin-btn-sm" type="submit">{t.ivory.release}</button>
          </form>
        ) : null}
        {conversation.status !== "closed" ? (
          <form action={closeIvoryConversationAction}>
            <input type="hidden" name="id" value={conversation.id} />
            <button className="admin-btn secondary admin-btn-sm" type="submit">{t.ivory.close}</button>
          </form>
        ) : null}
      </div>

      <div id="ivory-messages" className="admin-ivory-messages">
        {conversation.messages.map((message) => {
          const catalog = ivoryCatalogPayload(message.payload);
          const deliveryStatus=message.role==="staff" ? staffDeliveryState(message.payload) : undefined;
          const deliveryLabel=deliveryStatus ? {pending:t.ivory.deliveryPending,accepted:t.ivory.deliveryAccepted,rejected:t.ivory.deliveryRejected,unconfirmed:t.ivory.deliveryUnconfirmed}[deliveryStatus] : undefined;
          const side = message.role === "customer" ? "customer" : message.role === "staff" ? "staff" : "bot";
          return (
            <div key={message.id} className={`admin-ivory-msg from-${side}`}>
              <div className="admin-ivory-bubble">
                <span className="admin-ivory-who">
                  {roleLabel[message.role] || message.role} · {ivoryTime(message.createdAt, locale, false)}
                </span>
                {catalog ? (
                  <>
                    <p>{catalog.intro}</p>
                    <Cards cards={[...catalog.exact, ...catalog.alternatives]} />
                  </>
                ) : (
                  <p>{message.body}</p>
                )}
                {deliveryLabel ? <small className="admin-ivory-meta" role={deliveryStatus==="rejected" || deliveryStatus==="unconfirmed" ? "alert" : undefined}>{deliveryLabel}</small> : null}
              </div>
            </div>
          );
        })}
        <IvoryScrollEnd id="ivory-messages" />
      </div>

      <form action={replyIvoryConversationAction} className="admin-ivory-reply">
        <input type="hidden" name="id" value={conversation.id} />
        <label>
          <span>{t.ivory.reply}</span>
          <textarea name="body" rows={3} maxLength={1000} required placeholder={t.ivory.replyPlaceholder} />
        </label>
        <button className="admin-btn" type="submit">{t.ivory.send}</button>
      </form>
    </AdminShell>
  );
}
