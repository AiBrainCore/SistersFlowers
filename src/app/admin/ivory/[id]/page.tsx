import { FlowerRushQuote } from "@/components/admin/flower-rush-quote";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminShell } from "@/app/admin/_shell";
import { IvoryLive, IvoryScrollEnd } from "@/components/admin/ivory-live";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { ivoryCatalogPayload, ivoryTime } from "@/lib/ivory-admin";
import { staffRushVoucherStatus } from "@/features/ivory/flower-rush-server";
import { rushCopy, voucherCopy } from "@/features/ivory/flower-rush-copy";
import { staffDeliveryState } from "@/features/ivory/staff-delivery";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";
import type { IvoryProductCard } from "@/features/ivory/types";
import {
  assignIvoryCityAction,
  closeIvoryConversationAction,
  releaseIvoryConversationAction,
  replyIvoryConversationAction,
  takeIvoryConversationAction,
  redeemFlowerRushAction,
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
  params,searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams:Promise<{rush?:string}>;
}) {
  const staff = await requireStaff({ minRole: "manager" });
  const { locale, t } = await getAdminT();
  const { id } = await params;
  const {rush}=await searchParams;
  const conversation = await prisma.ivoryConversation.findFirst({
    where: { id, ...ivoryConversationWhereForCityScope(staff.cityScope) },
    include: { messages: { orderBy: { createdAt: "asc" }, take: 200 }, flowerRush:{ where:{OR:[{finishedAt:{not:null}},{rewardCode:{not:null}}]},orderBy:{finishedAt:"desc"},take:5,select:{rewardCode:true,rewardPercent:true,rewardIsLive:true,rewardExpiresAt:true,redeemedAt:true,redeemedOrderId:true,state:true,id:true,campaign:true} } },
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

      {rush==="rejected"?<p role="alert">{locale==="vi"?"Không thể sử dụng ưu đãi. Kiểm tra mã đơn, giá hoa trước giảm, số tiền giảm và hạn dùng.":"Reward not recorded. Check order reference, original flower subtotal, discount and expiry."}</p>:rush==="redeemed"?<p role="status">{locale==="vi"?"Đã ghi nhận ưu đãi.":"Reward recorded."}</p>:null}
      {conversation.flowerRush.map(r=>{
        const expires=r.rewardExpiresAt?new Intl.DateTimeFormat(locale==="zh"?"zh-CN":locale,{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"Asia/Ho_Chi_Minh"}).format(r.rewardExpiresAt)+" ICT":null;
        const voucher=staffRushVoucherStatus(r);
        const vc=voucherCopy[locale];
        const state=r.state as unknown as {score?:number;bestScore?:number}|null;
        const score=Math.max(state?.score??0,state?.bestScore??0);
        return <div key={r.id} className="admin-ivory-bubble" style={{border:"1px solid #b0542c",marginBottom:10,padding:12}}><strong>🌸 Flower Rush · {score} {locale==="vi"?"điểm":"points"} · {r.rewardPercent}%</strong>
          <p>{r.rewardCode||"—"} · {voucher==="test"?rushCopy[locale].test:voucher==="available"?vc.expires+" "+expires:voucher==="expired"||voucher==="redeemed"||voucher==="inactive"?vc[voucher]:rushCopy[locale].noReward}</p>
          {voucher==="available"&&<p>{locale==="vi"?"Áp dụng cho một đơn hoa Đà Nẵng, tối đa 100.000đ, không cộng dồn, không gồm giao hàng.":"One Da Nang flower order, max ₫100,000, no stacking or delivery discount."}</p>}
          {voucher==="available"&&<form action={redeemFlowerRushAction} style={{display:"grid",gap:8,marginTop:8}}>
            <input type="hidden" name="id" value={conversation.id}/><input type="hidden" name="rewardId" value={r.id}/>
            <FlowerRushQuote percent={r.rewardPercent} locale={locale}/>
            <label>{locale==="vi"?"Mã đơn hàng đã giảm giá":"Discounted order reference"} <input required name="orderReference" maxLength={80}/></label>
            <label><input required type="checkbox" name="confirmed"/> {locale==="vi"?"Đã xác minh khách hàng, giảm giá đúng, không cộng dồn.":"Verified customer, correct flower discount, no stacking."}</label>
            <button className="admin-btn" type="submit">{locale==="vi"?"Ghi nhận đã sử dụng":"Record redemption"}</button>
          </form>}
        </div>;
      })}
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
