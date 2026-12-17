/**
 * Production planning helpers — separate from customer delivery date/time.
 * Early-morning deliveries (before EARLY_DELIVERY_HOUR Saigon) suggest
 * previous-day production; staff may override productionDate.
 */

import type { Prisma } from "@prisma/client";
import { addDaysYmd, parseYmd } from "@/lib/saigon-date";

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
  /** Explicit override from staff (wins when valid YMD). */
  productionDate?: string | null;
}) {
  const override = parseYmd(input.productionDate);
  if (override) return override;

  const delivery = parseYmd(input.deliveryDate);
  if (!delivery) return null;

  if (isEarlyMorningDelivery(input.deliveryTime)) {
    return addDaysYmd(delivery, -1);
  }
  return delivery;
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

  // Work / production plan
  return {
    OR: [
      { productionDate: day },
      // Legacy rows without productionDate: treat delivery day as work day
      {
        AND: [
          { OR: [{ productionDate: null }, { productionDate: "" }] },
          { deliveryDate: day },
        ],
      },
      // Legacy early-morning next-day deliveries still need prep on `day`
      {
        AND: [
          { OR: [{ productionDate: null }, { productionDate: "" }] },
          { deliveryDate: nextDay },
          {
            OR: [
              { deliveryTime: { startsWith: "00" } },
              { deliveryTime: { startsWith: "01" } },
              { deliveryTime: { startsWith: "02" } },
              { deliveryTime: { startsWith: "03" } },
              { deliveryTime: { startsWith: "04" } },
              { deliveryTime: { startsWith: "05" } },
              { deliveryTime: { startsWith: "06" } },
              { deliveryTime: { startsWith: "07" } },
              { deliveryTime: { startsWith: "08" } },
              { deliveryTime: { startsWith: "09" } },
              { deliveryTime: { startsWith: "0:" } },
              { deliveryTime: { startsWith: "1:" } },
              { deliveryTime: { startsWith: "2:" } },
              { deliveryTime: { startsWith: "3:" } },
              { deliveryTime: { startsWith: "4:" } },
              { deliveryTime: { startsWith: "5:" } },
              { deliveryTime: { startsWith: "6:" } },
              { deliveryTime: { startsWith: "7:" } },
              { deliveryTime: { startsWith: "8:" } },
              { deliveryTime: { startsWith: "9:" } },
              { deliveryTime: { startsWith: "7h" } },
              { deliveryTime: { startsWith: "8h" } },
              { deliveryTime: { startsWith: "9h" } },
              { deliveryTime: { startsWith: "7H" } },
              { deliveryTime: { startsWith: "8H" } },
              { deliveryTime: { startsWith: "9H" } },
            ],
          },
        ],
      },
    ],
  };
}
