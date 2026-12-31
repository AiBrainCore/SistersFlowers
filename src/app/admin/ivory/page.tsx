import Link from "next/link";
import { getIvoryServiceHours } from "@/features/ivory/service-hours-server";
import { saveIvoryServiceHoursAction } from "./actions";
import { AdminShell } from "@/app/admin/_shell";
import { IvoryLive } from "@/components/admin/ivory-live";
import { readAdminCityView } from "@/lib/admin-city-context";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { prisma } from "@/lib/db";
import { ivoryPreview, ivoryTime } from "@/lib/ivory-admin";
import { ivoryConversationWhereForCityScope } from "@/lib/staff-roles";

const STATUS_ORDER: Record<string, number> = { waiting_staff: 0, staff: 1, bot: 2, closed: 3 };

export default async function AdminIvoryPage({searchParams}:{searchParams:Promise<{hours?:string}>}) {
  const staff = await requireStaff({ minRole: "manager" });
  const { locale, t } = await getAdminT();
  const cityView = await readAdminCityView(staff.cityScope);
  const canEditHours = staff.cityScope === "danang" || staff.cityScope === "both";
  const hours = canEditHours ? await getIvoryServiceHours() : null;
  const flash = (await searchParams).hours;
  const vi = locale === "vi";
  const conversations = await prisma.ivoryConversation.findMany({
    where: {
      ...ivoryConversationWhereForCityScope(staff.cityScope),
      ...(cityView === "all" ? {} : { citySlug: cityView }),
    },
    orderBy: [{nightStaffRequestedAt:{sort:"desc",nulls:"last"}},{lastMessageAt:"desc"}],
    take: 120,
    include: {
      messages: { orderBy: { createdAt: "desc" }, take: 6 },
    },
  });
  const sorted = [...conversations].sort(
    (a, b) =>
      Number(Boolean(b.nightStaffRequestedAt))-Number(Boolean(a.nightStaffRequestedAt)) ||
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
      {hours ? <details className="admin-ivory-intro" open={Boolean(flash)}>
        <summary>{vi ? "Giờ làm việc Ivory · Đà Nẵng" : "Ivory service hours · Da Nang"}</summary>
        {flash ? <p role="status">{flash==="saved"?(vi?"Đã lưu":"Saved"):(vi?"Giờ hoặc thời lượng không hợp lệ":"Invalid hours or durations")}</p> : null}
        <form action={saveIvoryServiceHoursAction} className="admin-ivory-actions" style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))",gap:12,padding:12}}>
          <label><input name="enabled" type="checkbox" defaultChecked={hours.enabled}/> {vi?"Bật chế độ ngoài giờ":"Enable after-hours mode"}</label>
          <label>{vi?"Mở cửa":"Opens"}<input name="opensAt" type="time" defaultValue={hours.opensAt} required/></label>
          <label>{vi?"Đóng cửa":"Closes"}<input name="closesAt" type="time" defaultValue={hours.closesAt} required/></label>
          {(["simpleMinutes","mediumMinutes","complexMinutes","deliveryMinutes"] as const).map((key,i)=><label key={key}>{(vi?["Đơn giản","Vừa","Phức tạp","Giao hàng"]:["Simple","Medium","Complex","Delivery buffer"])[i]} (min)<input name={key} type="number" min={15} max={480} defaultValue={hours[key]} required/></label>)}
          <button className="admin-btn primary" type="submit">{vi?"Lưu":"Save"}</button>
        </form>
        <small>{vi?"Chỉ áp dụng cho Messenger Đà Nẵng. Xác nhận lịch trước khi bật.":"Da Nang Messenger only. Confirm the schedule before enabling."}</small>
      </details>:null}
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
                <span className="admin-ivory-preview">{row.nightStaffRequestedAt ? (vi?"Ngoài giờ · cần nhân viên: ":"After hours · florist requested: ") : ""}{preview || "—"}</span>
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
