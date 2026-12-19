import type { ActivityEvent } from "@/lib/order-activity";
import { activityStatusLabel } from "@/lib/order-activity";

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
  const loc = locale === "vi" ? "vi-VN" : "en-GB";

  return (
    <div className="admin-card admin-order-detail-card">
      <h2>{title}</h2>
      {events.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13, opacity: 0.7 }}>{empty}</p>
      ) : (
        <ul className="admin-order-activity">
          {events.map((ev) => (
            <li key={ev.id} className={`admin-order-activity-item kind-${ev.kind}`}>
              <div className="admin-order-activity-meta">
                <time dateTime={ev.at.toISOString()}>
                  {ev.at.toLocaleString(loc)}
                </time>
                <span className="admin-order-activity-actor">
                  {ev.system ? "SYSTEM" : ev.actor}
                  {ev.role ? ` · ${ev.role}` : ""}
                </span>
              </div>
              <div className="admin-order-activity-title">{ev.title}</div>
              {ev.fromStatus !== undefined &&
              ev.toStatus &&
              ev.fromStatus !== ev.toStatus ? (
                <div className="admin-order-activity-status">
                  {activityStatusLabel(ev.fromStatus, { source })}
                  {" → "}
                  <strong>
                    {activityStatusLabel(ev.toStatus, { source })}
                  </strong>
                </div>
              ) : null}
              {ev.changes && ev.changes.length > 0 ? (
                <ul className="admin-order-activity-changes">
                  {ev.changes.map((c) => (
                    <li key={`${ev.id}-${c.field}`}>
                      <span className="admin-order-activity-field">{c.field}</span>
                      <span className="admin-order-activity-from">{c.from}</span>
                      <span aria-hidden="true">→</span>
                      <span className="admin-order-activity-to">{c.to}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {ev.note && !ev.changes?.length ? (
                <div className="admin-order-activity-note">{ev.note}</div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
