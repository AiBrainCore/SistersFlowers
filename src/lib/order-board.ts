/**
 * Unified ops board for web + studio orders.
 *
 * New = unpaid / unverified online orders still awaiting payment (no Accept step).
 * Waiting = committed work (manual create or verified payment sets acknowledgedAt).
 * Then Making → Ready → Done (Delivered or Pickup by fulfillment).
 */

import type { Prisma } from "@prisma/client";
import {
  addDaysYmd,
  formatDayShort,
  parseYmd,
} from "@/lib/saigon-date";

export const BOARD_STAGES = [
  "new",
  "waiting",
  "making",
  "ready",
  "done",
  "cancelled",
] as const;

export type BoardStage = (typeof BOARD_STAGES)[number];

/** Four progress nodes under each card (Waiting → … → Done). */
export const BOARD_PROGRESS = ["waiting", "making", "ready", "done"] as const;
export type BoardProgressStep = (typeof BOARD_PROGRESS)[number];

export type BoardOrderLike = {
  status: string;
  source: string;
  fulfillment: string;
  acknowledgedAt?: Date | string | null;
};

/** Statuses that leave the New/Waiting queues (shop + studio). */
const EARLY_STAGE_EXCLUDE: Prisma.OrderWhereInput = {
  NOT: {
    OR: [
      {
        source: "studio",
        status: { in: ["making", "ready", "delivered", "cancelled", "exception"] },
      },
      {
        source: { not: "studio" },
        status: {
          in: [
            "preparing",
            "ready_for_pickup",
            "ready_for_dispatch",
            "delivered",
            "completed",
            "out_for_delivery",
            "cancelled",
            "exception",
          ],
        },
      },
    ],
  },
};

/**
 * Prisma where for a board stage — keeps filtering in SQL instead of loading
 * hundreds of rows and classifying in Node.
 */
export function boardStageWhere(
  stage: BoardStage | "all",
): Prisma.OrderWhereInput {
  if (stage === "all") {
    return { status: { notIn: ["cancelled", "exception"] } };
  }
  if (stage === "cancelled") {
    return { status: { in: ["cancelled", "exception"] } };
  }
  if (stage === "making") {
    return {
      OR: [
        { source: "studio", status: "making" },
        { source: { not: "studio" }, status: "preparing" },
      ],
    };
  }
  if (stage === "ready") {
    return {
      OR: [
        { source: "studio", status: "ready" },
        {
          source: { not: "studio" },
          status: { in: ["ready_for_pickup", "ready_for_dispatch"] },
        },
      ],
    };
  }
  if (stage === "done") {
    return {
      OR: [
        { source: "studio", status: "delivered" },
        {
          source: { not: "studio" },
          status: { in: ["delivered", "completed", "out_for_delivery"] },
        },
      ],
    };
  }
  if (stage === "new") {
    return { AND: [EARLY_STAGE_EXCLUDE, { acknowledgedAt: null }] };
  }
  return { AND: [EARLY_STAGE_EXCLUDE, { acknowledgedAt: { not: null } }] };
}

export function orderBoardStage(order: BoardOrderLike): BoardStage {
  const status = order.status;
  if (status === "cancelled" || status === "exception") return "cancelled";

  if (order.source === "studio") {
    if (status === "making") return "making";
    if (status === "ready") return "ready";
    if (status === "delivered") return "done";
    // studio "new" (and any unknown early status)
    return order.acknowledgedAt ? "waiting" : "new";
  }

  if (
    status === "delivered" ||
    status === "completed" ||
    status === "out_for_delivery"
  ) {
    return "done";
  }
  if (status === "ready_for_pickup" || status === "ready_for_dispatch") {
    return "ready";
  }
  if (status === "preparing") return "making";

  // new / awaiting_* / confirmed
  return order.acknowledgedAt ? "waiting" : "new";
}

/** How many progress nodes are filled (0–4). New = 0 until waiting. */
export function boardProgressFilled(stage: BoardStage): number {
  if (stage === "new" || stage === "cancelled") return 0;
  if (stage === "waiting") return 1;
  if (stage === "making") return 2;
  if (stage === "ready") return 3;
  return 4;
}

export function boardDoneLabel(
  fulfillment: string,
  labels: { delivered: string; pickup: string },
) {
  return fulfillment === "pickup" ? labels.pickup : labels.delivered;
}

export function countBoardStages(orders: BoardOrderLike[]) {
  const counts: Record<BoardStage, number> = {
    new: 0,
    waiting: 0,
    making: 0,
    ready: 0,
    done: 0,
    cancelled: 0,
  };
  for (const order of orders) {
    counts[orderBoardStage(order)] += 1;
  }
  return counts;
}

/** Delivery clock for list cards — prefer HH:mm from deliveryTime. */
export function boardTimeLabel(deliveryTime: string | null | undefined) {
  const raw = (deliveryTime || "").trim();
  if (!raw) return "—";
  // "17:00" / "17:00-18:00" / "17h"
  const m = raw.match(/(\d{1,2})\s*[:hH]\s*(\d{2})?/);
  if (m) {
    const hh = m[1].padStart(2, "0");
    const mm = (m[2] || "00").padStart(2, "0");
    return `${hh}:${mm}`;
  }
  return raw.length > 8 ? raw.slice(0, 8) : raw;
}

export type BoardWhenLabels = {
  today: string;
  tomorrow: string;
  noDate: string;
};

/**
 * Card corner day + clock.
 *
 * When `selectedDayYmd` equals the order’s delivery date (viewing that day’s
 * delivery list), skip Today/Tomorrow — the nav already names the day.
 * Otherwise use Today/Tomorrow relative to Saigon “today”, or dd.mm.
 */
export function boardWhenParts(input: {
  deliveryDate?: string | null;
  deliveryTime?: string | null;
  todayYmd: string;
  /** Calendar day currently open on the board (optional). */
  selectedDayYmd?: string | null;
  locale: string;
  labels: BoardWhenLabels;
}) {
  const time = boardTimeLabel(input.deliveryTime);
  const date = parseYmd(input.deliveryDate);
  if (!date) {
    return { day: input.labels.noDate, time };
  }

  const selected = parseYmd(input.selectedDayYmd);
  if (selected && date === selected) {
    // On the selected delivery day: show absolute short date only if it is not
    // “today” in the nav sense — prefer bare time via empty day when selected
    // day equals real today or an explicitly picked day.
    return { day: "", time };
  }

  const tomorrow = addDaysYmd(input.todayYmd, 1);
  if (date === input.todayYmd) {
    return { day: input.labels.today, time };
  }
  if (date === tomorrow) {
    return { day: input.labels.tomorrow, time };
  }
  return {
    day: formatDayShort(date, input.locale),
    time,
  };
}
