/**
 * Proactive production / delivery deadline alerts.
 * Alerts are operational indicators — not order statuses.
 * Timezone: Asia/Saigon. Thresholds are configurable constants (not permanent business law).
 */

import { prisma } from "@/lib/db";
import { orderBoardStage, type BoardStage } from "@/lib/order-board";
import {
  parseDeliveryHour,
  suggestProductionDate,
} from "@/lib/order-production-plan";
import { addDaysYmd, parseYmd, startOfDaySaigon, ymdInSaigon } from "@/lib/saigon-date";
import { orderWhereForCityScope } from "@/lib/staff-roles";

export type AlertSeverity = "reminder" | "urgent" | "critical";

/**
 * Documented defaults — tune per salon schedule later.
 * productionDayEndHour: assumed end of prep window on productionDate (Saigon).
 */
export const PRODUCTION_ALERT_CONFIG = {
  /** Assumed end of production workday (Saigon local hour). */
  productionDayEndHour: 20,
  /** Hours before day-end → REMINDER. */
  reminderHoursBeforeEnd: 4,
  /** Hours before day-end → URGENT. */
  urgentHoursBeforeEnd: 2,
  /** Hours before delivery time → delivery REMINDER (READY orders). */
  deliveryReminderHours: 3,
  /** Hours before delivery → delivery URGENT if still READY (not out). */
  deliveryUrgentHours: 1.5,
} as const;

export type ProductionAlert = {
  id: string;
  orderId: string;
  code: string;
  source: string;
  fulfillment: string;
  severity: AlertSeverity;
  kind: "production" | "delivery" | "deposit";
  stage: BoardStage;
  productionDate: string | null;
  deliveryDate: string | null;
  deliveryTime: string | null;
  itemSummary: string;
  messageEn: string;
  messageVi: string;
  /** Epoch ms when this severity became active (for sorting). */
  dueAt: number;
  /** Delivery deadline used for the visible time-left / overdue clock. */
  deliveryDueAt: number | null;
};

function saigonParts(now: Date) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Saigon",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(now).map((p) => [p.type, p.value]),
  );
  const ymd = `${parts.year}-${parts.month}-${parts.day}`;
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  return { ymd, hour, minute, minutes: hour * 60 + minute };
}

function productionDeadlineMs(productionYmd: string, endHour: number) {
  return startOfDaySaigon(productionYmd).getTime() + endHour * 60 * 60 * 1000;
}

function deliveryDeadlineMs(
  deliveryYmd: string | null,
  deliveryTime: string | null,
) {
  const day = parseYmd(deliveryYmd);
  if (!day) return null;
  const hour = parseDeliveryHour(deliveryTime);
  const h = hour === null ? 12 : hour;
  const m = (() => {
    const raw = (deliveryTime || "").trim();
    const match = raw.match(/\d{1,2}\s*[:hH]\s*(\d{2})/);
    if (!match) return 0;
    const n = Number(match[1]);
    return Number.isFinite(n) && n >= 0 && n < 60 ? n : 0;
  })();
  return startOfDaySaigon(day).getTime() + (h * 60 + m) * 60 * 1000;
}

function severityForProduction(input: {
  nowMs: number;
  productionYmd: string;
  todayYmd: string;
  cfg: typeof PRODUCTION_ALERT_CONFIG;
}): AlertSeverity | null {
  const endMs = productionDeadlineMs(
    input.productionYmd,
    input.cfg.productionDayEndHour,
  );
  const reminderMs =
    endMs - input.cfg.reminderHoursBeforeEnd * 60 * 60 * 1000;
  const urgentMs = endMs - input.cfg.urgentHoursBeforeEnd * 60 * 60 * 1000;

  if (input.productionYmd < input.todayYmd || input.nowMs >= endMs) {
    return "critical";
  }
  if (input.nowMs >= urgentMs) return "urgent";
  if (input.nowMs >= reminderMs) return "reminder";
  // Same production day early morning — still soft reminder if delivery is early next day
  if (input.productionYmd === input.todayYmd) return "reminder";
  return null;
}

function bumpByDeliveryProximity(
  current: AlertSeverity | null,
  input: {
    nowMs: number;
    deliveryMs: number | null;
    cfg: typeof PRODUCTION_ALERT_CONFIG;
  },
): AlertSeverity | null {
  if (input.deliveryMs === null) return current;
  const hoursLeft = (input.deliveryMs - input.nowMs) / (60 * 60 * 1000);
  let next = current;
  if (hoursLeft <= input.cfg.deliveryUrgentHours) {
    next = rankUp(next, "critical");
  } else if (hoursLeft <= input.cfg.deliveryReminderHours + 6) {
    // Within ~9h of early morning delivery on production evening
    next = rankUp(next, "urgent");
  } else if (hoursLeft <= 24) {
    next = rankUp(next, "reminder");
  }
  return next;
}

function rankUp(
  current: AlertSeverity | null,
  candidate: AlertSeverity,
): AlertSeverity {
  const rank = { reminder: 1, urgent: 2, critical: 3 };
  if (!current) return candidate;
  return rank[candidate] > rank[current] ? candidate : current;
}

function itemSummary(
  items: { name: string; qty: number }[],
): string {
  if (!items.length) return "—";
  const first = items[0];
  const more = items.length > 1 ? ` +${items.length - 1}` : "";
  return `${first.qty}× ${first.name}${more}`;
}

function messages(input: {
  severity: AlertSeverity;
  kind: "production" | "delivery";
  deliveryTime: string | null;
  deliveryDate: string | null;
}): { en: string; vi: string } {
  const time = input.deliveryTime || "—";
  const date = input.deliveryDate || "—";
  if (input.kind === "delivery") {
    return {
      en: `Delivery ${date} ${time} — Deliver.`,
      vi: `Giao ${date} ${time} — Giao hàng.`,
    };
  }
  if (input.severity === "critical") {
    return {
      en: `Production overdue — delivery ${date} ${time} not marked Ready.`,
      vi: `Đơn giao ${time} ngày ${date} chưa xác nhận hoàn thành sản xuất!`,
    };
  }
  if (input.severity === "urgent") {
    return {
      en: `Production deadline soon — update to Making/Ready or finish the bouquet.`,
      vi: `Sắp hết hạn làm hoa — cập nhật Making/Ready hoặc hoàn tất bó hoa.`,
    };
  }
  return {
    en: `Production due today — start or confirm when flowers are ready.`,
    vi: `Hôm nay cần làm hoa — bắt đầu hoặc xác nhận khi sẵn sàng.`,
  };
}

/**
 * Pure evaluator for one order — used by list + tests.
 */
export function evaluateOrderProductionAlert(
  order: {
    id: string;
    reference: string;
    saleCode?: string | null;
    status: string;
    source: string;
    fulfillment: string;
    acknowledgedAt?: Date | string | null;
    paymentStatus?: string | null;
    depositRequired?: number | null;
    depositAmount?: number | null;
    productionDate?: string | null;
    deliveryDate?: string | null;
    deliveryTime?: string | null;
    items?: { name: string; qty: number }[];
  },
  now: Date = new Date(),
  cfg: typeof PRODUCTION_ALERT_CONFIG = PRODUCTION_ALERT_CONFIG,
): ProductionAlert | null {
  const stage = orderBoardStage(order);
  if (stage === "cancelled" || stage === "done") {
    return null;
  }
  const depositWaiting =
    order.source === "studio" &&
    stage === "new" &&
    Math.max(0, order.depositRequired || 0) > 0 &&
    Math.max(0, order.depositAmount || 0) < Math.max(0, order.depositRequired || 0);
  if (stage === "new" && !depositWaiting) {
    return null;
  }

  const { ymd: todayYmd } = saigonParts(now);
  const nowMs = now.getTime();
  const productionYmd =
    parseYmd(order.productionDate) ||
    suggestProductionDate({
      deliveryDate: order.deliveryDate,
      deliveryTime: order.deliveryTime,
    });
  const deliveryMs = deliveryDeadlineMs(
    order.deliveryDate ?? null,
    order.deliveryTime ?? null,
  );
  const code = order.saleCode || order.reference;

  if (depositWaiting) {
    const deadline = deliveryMs ?? (productionYmd
      ? productionDeadlineMs(productionYmd, cfg.productionDayEndHour)
      : null);
    if (deadline == null) return null;
    const hoursLeft = (deadline - nowMs) / (60 * 60 * 1000);
    let sev: AlertSeverity | null = null;
    if (hoursLeft <= 0) sev = "critical";
    else if (hoursLeft <= cfg.deliveryUrgentHours) sev = "urgent";
    else if (hoursLeft <= cfg.reminderHoursBeforeEnd) sev = "reminder";
    if (!sev) return null;
    return {
      id: `deposit:${order.id}`,
      orderId: order.id,
      code,
      source: order.source,
      fulfillment: order.fulfillment,
      severity: sev,
      kind: "deposit",
      stage,
      productionDate: productionYmd,
      deliveryDate: order.deliveryDate || null,
      deliveryTime: order.deliveryTime || null,
      itemSummary: itemSummary(order.items || []),
      messageEn: `Deposit still unpaid for ${code}.`,
      messageVi: `Đơn ${code} vẫn chưa nhận cọc.`,
      dueAt: deadline,
      deliveryDueAt: deliveryMs,
    };
  }

  if (stage === "waiting" || stage === "making") {
    if (!productionYmd) {
      // No production day — still warn if delivery is imminent
      const sev = bumpByDeliveryProximity(null, {
        nowMs,
        deliveryMs,
        cfg,
      });
      if (!sev) return null;
      const msg = messages({
        severity: sev,
        kind: "production",
        deliveryTime: order.deliveryTime || null,
        deliveryDate: order.deliveryDate || null,
      });
      return {
        id: `prod:${order.id}`,
        orderId: order.id,
        code,
        source: order.source,
        fulfillment: order.fulfillment,
        severity: sev,
        kind: "production",
        stage,
        productionDate: null,
        deliveryDate: order.deliveryDate || null,
        deliveryTime: order.deliveryTime || null,
        itemSummary: itemSummary(order.items || []),
        messageEn: msg.en,
        messageVi: msg.vi,
        dueAt: deliveryMs || nowMs,
        deliveryDueAt: deliveryMs,
      };
    }

    // Future production day — quiet unless delivery is very soon
    if (productionYmd > todayYmd) {
      const sev = bumpByDeliveryProximity(null, { nowMs, deliveryMs, cfg });
      if (!sev || sev === "reminder") return null;
      const msg = messages({
        severity: sev,
        kind: "production",
        deliveryTime: order.deliveryTime || null,
        deliveryDate: order.deliveryDate || null,
      });
      return {
        id: `prod:${order.id}`,
        orderId: order.id,
        code,
        source: order.source,
        fulfillment: order.fulfillment,
        severity: sev,
        kind: "production",
        stage,
        productionDate: productionYmd,
        deliveryDate: order.deliveryDate || null,
        deliveryTime: order.deliveryTime || null,
        itemSummary: itemSummary(order.items || []),
        messageEn: msg.en,
        messageVi: msg.vi,
        dueAt: deliveryMs || productionDeadlineMs(productionYmd, cfg.productionDayEndHour),
        deliveryDueAt: deliveryMs,
      };
    }

    let sev = severityForProduction({
      nowMs,
      productionYmd,
      todayYmd,
      cfg,
    });
    sev = bumpByDeliveryProximity(sev, { nowMs, deliveryMs, cfg });
    if (!sev) return null;

    const msg = messages({
      severity: sev,
      kind: "production",
      deliveryTime: order.deliveryTime || null,
      deliveryDate: order.deliveryDate || null,
    });
    return {
      id: `prod:${order.id}`,
      orderId: order.id,
      code,
      source: order.source,
        fulfillment: order.fulfillment,
      severity: sev,
      kind: "production",
      stage,
      productionDate: productionYmd,
      deliveryDate: order.deliveryDate || null,
      deliveryTime: order.deliveryTime || null,
      itemSummary: itemSummary(order.items || []),
      messageEn: msg.en,
      messageVi: msg.vi,
      dueAt: productionDeadlineMs(productionYmd, cfg.productionDayEndHour),
      deliveryDueAt: deliveryMs,
    };
  }

  // READY — delivery monitoring only
  if (stage === "ready" && deliveryMs !== null) {
    const hoursLeft = (deliveryMs - nowMs) / (60 * 60 * 1000);
    let sev: AlertSeverity | null = null;
    if (hoursLeft <= 0) sev = "critical";
    else if (hoursLeft <= cfg.deliveryUrgentHours) sev = "urgent";
    else if (hoursLeft <= cfg.deliveryReminderHours) sev = "reminder";
    if (!sev) return null;
    const msg = messages({
      severity: sev,
      kind: "delivery",
      deliveryTime: order.deliveryTime || null,
      deliveryDate: order.deliveryDate || null,
    });
    return {
      id: `del:${order.id}`,
      orderId: order.id,
      code,
      source: order.source,
        fulfillment: order.fulfillment,
      severity: sev,
      kind: "delivery",
      stage,
      productionDate: productionYmd,
      deliveryDate: order.deliveryDate || null,
      deliveryTime: order.deliveryTime || null,
      itemSummary: itemSummary(order.items || []),
      messageEn: msg.en,
      messageVi: msg.vi,
      dueAt: deliveryMs,
      deliveryDueAt: deliveryMs,
    };
  }

  return null;
}

export async function listProductionAlerts(input?: {
  limit?: number;
  cityScope?: "danang" | "dalat" | "both";
  now?: Date;
}): Promise<ProductionAlert[]> {
  const limit = input?.limit ?? 40;
  const now = input?.now ?? new Date();
  const today = ymdInSaigon(now);
  const tomorrow = addDaysYmd(today, 1);
  const yesterday = addDaysYmd(today, -1);

  const cityWhere = orderWhereForCityScope(input?.cityScope ?? "both");

  const orders = await prisma.order.findMany({
    where: {
      AND: [
        cityWhere,
        {
          status: {
            notIn: ["cancelled", "exception", "delivered", "completed"],
          },
          OR: [
            { productionDate: { in: [yesterday, today, tomorrow] } },
            { deliveryDate: { in: [today, tomorrow] } },
            {
              AND: [
                { productionDate: null },
                { deliveryDate: { in: [today, tomorrow] } },
              ],
            },
          ],
        },
      ],
    },
    take: 120,
    orderBy: [{ deliveryDate: "asc" }, { deliveryTime: "asc" }],
    select: {
      id: true,
      reference: true,
      saleCode: true,
      status: true,
      source: true,
      fulfillment: true,
      acknowledgedAt: true,
      paymentStatus: true,
      depositRequired: true,
      depositAmount: true,
      productionDate: true,
      deliveryDate: true,
      deliveryTime: true,
      items: { select: { name: true, qty: true }, take: 3 },
    },
  });

  const alerts: ProductionAlert[] = [];
  for (const order of orders) {
    const alert = evaluateOrderProductionAlert(order, now);
    if (alert) alerts.push(alert);
  }

  const rank = { critical: 3, urgent: 2, reminder: 1 };
  alerts.sort(
    (a, b) =>
      rank[b.severity] - rank[a.severity] || a.dueAt - b.dueAt,
  );
  return alerts.slice(0, limit);
}

export function alertSeverityRank(s: AlertSeverity) {
  return { reminder: 1, urgent: 2, critical: 3 }[s];
}
