import type { ActivityEvent } from "@/lib/order-activity";
import { activityStatusLabel } from "@/lib/order-activity";

const TIME_LOCALES: Record<string, string> = {
  vi: "vi-VN",
  en: "en-GB",
  ru: "ru-RU",
  ko: "ko-KR",
  zh: "zh-CN",
};

function paymentLabel(value: string, locale: string) {
  const key = value.trim().toLowerCase();
  const vi: Record<string, string> = {
    unpaid: "Chưa thanh toán",
    pending: "Chờ thanh toán",
    deposit: "Đã đặt cọc",
    paid: "Đã thanh toán",
    cod: "Thanh toán khi nhận",
    refunded: "Đã hoàn tiền",
  };
  const en: Record<string, string> = {
    unpaid: "Unpaid",
    pending: "Pending",
    deposit: "Deposit",
    paid: "Paid",
    cod: "Pay on receipt",
    refunded: "Refunded",
  };
  const map = locale === "vi" ? vi : en;
  return map[key] || value;
}

export function OrderActivityHistory({
  events,
  source,
  title,
  empty,
  locale,
}: {
  events: ActivityEvent[];
  source: string;
  title: string;
  empty: string;
  locale: string;
}) {
  const loc = TIME_LOCALES[locale] || "en-GB";

  return (
    <div className="admin-card admin-order-detail-card">
      <h2>{title}</h2>
      {events.length === 0 ? (
        <p className="admin-order-activity-empty">{empty}</p>
      ) : (
        <ul className="admin-order-activity">
          {events.map((ev) => {
            const statusLine = ev.toStatus
              ? ev.fromStatus
                ? `${activityStatusLabel(ev.fromStatus, { source, locale })} → ${activityStatusLabel(ev.toStatus, { source, locale })}`
                : activityStatusLabel(ev.toStatus, { source, locale })
              : null;
            const changes = (ev.changes || []).filter(
              (change) => change.field !== "status",
            );
            return (
              <li key={ev.id} className={`admin-order-activity-item kind-${ev.kind}`}>
                <div className="admin-order-activity-meta">
                  <time dateTime={ev.at.toISOString()}>
                    {ev.at.toLocaleString(loc, {
                      timeZone: "Asia/Ho_Chi_Minh",
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                  <span>{ev.system ? "SYSTEM" : ev.actor}</span>
                </div>
                <div className="admin-order-activity-title">
                  {statusLine || ev.title}
                </div>
                {changes.length > 0 ? (
                  <ul className="admin-order-activity-changes">
                    {changes.map((change) => (
                      <li key={`${ev.id}-${change.field}`}>
                        <span>{change.field}</span>
                        <span>
                          {change.field === "payment" || change.field === "paymentStatus"
                            ? paymentLabel(change.from, locale)
                            : change.from}
                          {" → "}
                          {change.field === "payment" || change.field === "paymentStatus"
                            ? paymentLabel(change.to, locale)
                            : change.to}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {ev.note && !statusLine && changes.length === 0 ? (
                  <div className="admin-order-activity-note">{ev.note}</div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
