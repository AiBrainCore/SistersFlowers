"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AlertSeverity, ProductionAlert } from "@/lib/order-production-alerts";
import { addDaysYmd, formatDayShort, parseYmd, ymdInSaigon } from "@/lib/saigon-date";
import { setStudioOrderStatusAction } from "@/app/admin/actions";
import { updateShopOrderStatusAction } from "@/app/admin/payments/actions";

type Labels = {
  title: string;
  mutedUntil: string;
  openOrder: string;
  startMaking: string;
  markReady: string;
  mute30: string;
  reminder: string;
  urgent: string;
  critical: string;
  empty: string;
  deliver: string;
  timeLeft: string;
  timeOverdue: string;
  tomorrow: string;
};

function clockLabel(
  dueAt: number,
  labels: Pick<Labels, "timeLeft" | "timeOverdue">,
) {
  const deltaMin = Math.round((dueAt - Date.now()) / 60_000);
  const abs = Math.abs(deltaMin);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  const clock = hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
  return (deltaMin < 0 ? labels.timeOverdue : labels.timeLeft).replace(
    "{time}",
    clock,
  );
}

function deliveryWhenLabel(a: ProductionAlert, tomorrowLabel: string, locale: string) {
  const day = parseYmd(a.deliveryDate);
  const today = ymdInSaigon();
  if (day && a.deliveryTime && day > today) {
    const dayLabel = day === addDaysYmd(today, 1) ? tomorrowLabel : formatDayShort(day, locale);
    return `${dayLabel} ${a.deliveryTime}`;
  }
  return a.deliveryTime || a.deliveryDate || "";
}

const MUTE_KEY = "sf-prod-alert-mute";

function loadMutes(): Record<string, number> {
  try {
    const raw = localStorage.getItem(MUTE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    const next: Record<string, number> = {};
    for (const [k, until] of Object.entries(parsed)) {
      if (typeof until === "number" && until > now) next[k] = until;
    }
    return next;
  } catch {
    return {};
  }
}

function saveMutes(map: Record<string, number>) {
  try {
    localStorage.setItem(MUTE_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

export function OrderProductionAlertsPanel({
  alerts,
  labels,
  locale,
  canOps,
}: {
  alerts: ProductionAlert[];
  labels: Labels;
  locale: string;
  canOps: boolean;
}) {
  const [mutes, setMutes] = useState<Record<string, number>>({});

  useEffect(() => {
    setMutes(loadMutes());
  }, []);

  const visible = alerts.filter((a) => {
    const until = mutes[a.orderId];
    return !until || until <= Date.now();
  });

  function muteOrder(orderId: string, minutes: number) {
    const next = { ...mutes, [orderId]: Date.now() + minutes * 60_000 };
    setMutes(next);
    saveMutes(next);
  }

  if (!alerts.length) return null;

  const severityLabel = (s: AlertSeverity) =>
    s === "critical"
      ? labels.critical
      : s === "urgent"
        ? labels.urgent
        : labels.reminder;

  return (
    <section className="admin-prod-alerts" aria-live="polite">
      <div className="admin-prod-alerts-head">
        <h2>
          {labels.title}
          {visible.length ? (
            <span className="admin-prod-alerts-count">{visible.length}</span>
          ) : null}
        </h2>
      </div>
      {visible.length === 0 ? (
        <p className="admin-prod-alerts-empty">{labels.empty}</p>
      ) : (
        <ul className="admin-prod-alerts-list">
          {visible.map((a) => (
            <li
              key={a.id}
              className={`admin-prod-alert severity-${a.severity}`}
            >
              <div className="admin-prod-alert-top">
                <span className={`admin-prod-alert-pill severity-${a.severity}`}>
                  {severityLabel(a.severity)}
                </span>
                <Link href={`/admin/orders/${a.orderId}`} prefetch={false}>
                  {a.code}
                </Link>
                <span className="admin-prod-alert-stage">{a.stage}</span>
                {a.kind === "delivery" ? (
                  <span className="admin-prod-alert-action">{labels.deliver}</span>
                ) : null}
                <span className="admin-prod-alert-time">
                  {deliveryWhenLabel(a, labels.tomorrow, locale)}
                </span>
                <span className="admin-prod-alert-clock">
                  {clockLabel(a.deliveryDueAt ?? a.dueAt, labels)}
                </span>
              </div>
              <div className="admin-prod-alert-actions">
                <Link
                  href={`/admin/orders/${a.orderId}`}
                  className="admin-btn admin-btn-sm secondary"
                  prefetch={false}
                >
                  {labels.openOrder}
                </Link>
                {canOps &&
                a.source === "studio" &&
                a.kind === "production" &&
                a.stage === "waiting" ? (
                  <form action={setStudioOrderStatusAction}>
                    <input type="hidden" name="id" value={a.orderId} />
                    <input type="hidden" name="status" value="making" />
                    <input type="hidden" name="returnTo" value="/admin/orders" />
                    <button type="submit" className="admin-btn admin-btn-sm">
                      {labels.startMaking}
                    </button>
                  </form>
                ) : null}
                {canOps &&
                a.source === "studio" &&
                a.kind === "production" &&
                (a.stage === "waiting" || a.stage === "making") ? (
                  <form action={setStudioOrderStatusAction}>
                    <input type="hidden" name="id" value={a.orderId} />
                    <input type="hidden" name="status" value="ready" />
                    <input type="hidden" name="returnTo" value="/admin/orders" />
                    <button type="submit" className="admin-btn admin-btn-sm">
                      {labels.markReady}
                    </button>
                  </form>
                ) : null}
                {canOps &&
                a.source !== "studio" &&
                a.kind === "production" &&
                a.stage === "waiting" ? (
                  <form action={updateShopOrderStatusAction}>
                    <input type="hidden" name="orderId" value={a.orderId} />
                    <input type="hidden" name="status" value="preparing" />
                    <input type="hidden" name="returnTo" value="/admin/orders" />
                    <button type="submit" className="admin-btn admin-btn-sm">
                      {labels.startMaking}
                    </button>
                  </form>
                ) : null}
                {canOps &&
                a.source !== "studio" &&
                a.kind === "production" &&
                (a.stage === "waiting" || a.stage === "making") ? (
                  <form action={updateShopOrderStatusAction}>
                    <input type="hidden" name="orderId" value={a.orderId} />
                    <input
                      type="hidden"
                      name="status"
                      value={
                        a.fulfillment === "pickup"
                          ? "ready_for_pickup"
                          : "ready_for_dispatch"
                      }
                    />
                    <input type="hidden" name="returnTo" value="/admin/orders" />
                    <button type="submit" className="admin-btn admin-btn-sm">
                      {labels.markReady}
                    </button>
                  </form>
                ) : null}
                <button
                  type="button"
                  className="admin-btn admin-btn-sm secondary"
                  onClick={() => muteOrder(a.orderId, 30)}
                >
                  {labels.mute30}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
