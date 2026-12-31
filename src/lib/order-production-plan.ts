/**
 * Production planning helpers — separate from customer delivery date/time.
 * Early-morning deliveries (before EARLY_DELIVERY_HOUR Saigon) suggest
 * previous-day production only for orders received before the delivery day.
 */

import type { Prisma } from "@prisma/client";
import { addDaysYmd, parseYmd, startOfDaySaigon, ymdInSaigon } from "@/lib/saigon-date";

/** Deliveries before this local hour suggest production on the previous calendar day. */
export const EARLY_DELIVERY_HOUR = 10;

/** Parse leading HH from deliveryTime strings like "07:00", "7h30", "07:00-08:00". */
export function parseDeliveryHour(deliveryTime: string | null | undefined) {
  const raw = (deliveryTime || "").trim();
  if (!raw) return null;
  const m = raw.match(/(\d{1,2})\s*[:hH]/);
  if (!m) return null;
  const hour = Number(m[1]);
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  return hour;
}

export function isEarlyMorningDelivery(deliveryTime: string | null | undefined) {
  const hour = parseDeliveryHour(deliveryTime);
  return hour !== null && hour < EARLY_DELIVERY_HOUR;
}

/**
 * Suggest production YMD from delivery date/time.
 * Early morning → previous day; otherwise same day as delivery.
 * Returns null when delivery date is missing.
 */
export function suggestProductionDate(input: {
  deliveryDate?: string | null;
  deliveryTime?: string | null;
  /** Explicit override from staff, bounded by the recorded order day for current/future deliveries. */
  productionDate?: string | null;
  createdAt?: Date;
}) {
  const override = parseYmd(input.productionDate);
  const delivery = parseYmd(input.deliveryDate);
  if (!delivery && !override) return null;
  const suggested = override || (isEarlyMorningDelivery(input.deliveryTime)
    ? addDaysYmd(delivery!, -1) : delivery!);
  // Historical backfilled orders may record an earlier actual production date.
  // For a current/future order, an automated or staff-selected production day
  // can never precede its actual creation day in Vietnam.
  const received = input.createdAt ? ymdInSaigon(input.createdAt) : null;
  if (received && (!delivery || delivery >= received) && suggested < received) return received;
  return suggested;
}

export type OrdersCalendarMode = "work" | "delivery";

/**
 * Prisma filter for the selected calendar day.
 * - delivery: orders scheduled to deliver that day (+ undated on real today only).
 * - work: orders whose productionDate is that day; legacy null falls back to
 *   deliveryDate = day, or next-day early-morning delivery needing prep today.
 */
export function ordersCalendarDayWhere(input: {
  mode: OrdersCalendarMode;
  day: string;
  todayYmd: string;
}): Prisma.OrderWhereInput {
  const day = parseYmd(input.day) || input.todayYmd;
  const nextDay = addDaysYmd(day, 1);

  if (input.mode === "delivery") {
    if (day === input.todayYmd) {
      return {
        OR: [
          { deliveryDate: day },
          { deliveryDate: null },
          { deliveryDate: "" },
        ],
      };
    }
    return { deliveryDate: day };
  }

  // Legacy rows without a production date use the same rule as new orders:
  // early orders are prep-on-previous-day only if they already existed then.
  const early: Prisma.OrderWhereInput = {
    OR: Array.from({ length: EARLY_DELIVERY_HOUR }, (_, h) =>
      [String(h), String(h).padStart(2, "0")].flatMap(hour =>
        [":", "h", "H", " :", " h", " H"].map(separator =>
          ({ deliveryTime: { startsWith: hour + separator } }))
      )
    ).flat(),
  };
  const noProduction: Prisma.OrderWhereInput = { OR: [{ productionDate: null }, { productionDate: "" }] };
  return {
    OR: [
      { productionDate: day },
      {
        AND: [
          noProduction,
          { deliveryDate: day },
          { OR: [{ deliveryTime: null }, { NOT: early }, { createdAt: { gte: startOfDaySaigon(day) } }] },
        ],
      },
      {
        AND: [
          noProduction, { deliveryDate: nextDay }, early,
          { createdAt: { lt: startOfDaySaigon(nextDay) } },
        ],
      },
    ],
  };
}
