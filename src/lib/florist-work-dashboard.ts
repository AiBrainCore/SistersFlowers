/**
 * Florist / viewer operational dashboard data — no financial aggregates.
 */

import { prisma } from "@/lib/db";
import {
  boardStageWhere,
  orderBoardStage,
  type BoardStage,
} from "@/lib/order-board";
import { listProductionAlerts } from "@/lib/order-production-alerts";
import {
  ordersCalendarDayWhere,
} from "@/lib/order-production-plan";
import { addDaysYmd, ymdInSaigon } from "@/lib/saigon-date";
import {
  orderWhereForCityScope,
  type CityScope,
} from "@/lib/staff-roles";
import { listOpsAlerts } from "@/lib/payments/alerts";
import type { StaffRole } from "@/lib/staff-roles";

export type FloristWorkStats = {
  cityLabel: string;
  todayYmd: string;
  tomorrowYmd: string;
  counts: Record<"waiting" | "making" | "ready" | "doneToday" | "urgent", number>;
  earlyTomorrow: number;
  workOrders: {
    id: string;
    code: string;
    stage: BoardStage;
    deliveryTime: string | null;
    deliveryDate: string | null;
    itemSummary: string;
    customerName: string;
  }[];
};

export async function loadFloristWorkDashboard(input: {
  cityScope: CityScope;
  role: StaffRole;
  cityLabel: string;
}) {
  const todayYmd = ymdInSaigon();
  const tomorrowYmd = addDaysYmd(todayYmd, 1);
  const cityWhere = orderWhereForCityScope(input.cityScope);
  const workDayWhere = ordersCalendarDayWhere({
    mode: "work",
    day: todayYmd,
    todayYmd,
  });
  const deliveryTodayWhere = ordersCalendarDayWhere({
    mode: "delivery",
    day: todayYmd,
    todayYmd,
  });

  const [
    waiting,
    making,
    ready,
    doneToday,
    workOrders,
    earlyTomorrowOrders,
    productionAlerts,
    opsAlerts,
  ] = await Promise.all([
    prisma.order.count({
      where: { AND: [cityWhere, boardStageWhere("waiting"), workDayWhere] },
    }),
    prisma.order.count({
      where: { AND: [cityWhere, boardStageWhere("making"), workDayWhere] },
    }),
    prisma.order.count({
      where: { AND: [cityWhere, boardStageWhere("ready"), workDayWhere] },
    }),
    prisma.order.count({
      where: { AND: [cityWhere, boardStageWhere("done"), deliveryTodayWhere] },
    }),
    prisma.order.findMany({
      where: {
        AND: [
          cityWhere,
          workDayWhere,
          {
            status: {
              notIn: ["cancelled", "exception", "delivered", "completed"],
            },
            NOT: {
              source: "studio",
              acknowledgedAt: null,
              depositRequired: { gt: 0 },
            },
          },
        ],
      },
      orderBy: [{ deliveryTime: "asc" }, { createdAt: "asc" }],
      take: 24,
      select: {
        id: true,
        reference: true,
        saleCode: true,
        status: true,
        source: true,
        fulfillment: true,
        acknowledgedAt: true,
        deliveryDate: true,
        deliveryTime: true,
        customerName: true,
        items: { take: 1, select: { name: true, qty: true } },
      },
    }),
    prisma.order.findMany({
      where: {
        AND: [
          cityWhere,
          { deliveryDate: tomorrowYmd },
          {
            status: {
              notIn: ["cancelled", "exception", "delivered", "completed"],
            },
          },
        ],
      },
      select: { deliveryTime: true },
      take: 80,
    }),
    listProductionAlerts({
      limit: 12,
      cityScope: input.cityScope,
    }),
    listOpsAlerts({
      limit: 8,
      cityScope: input.cityScope,
      role: input.role,
    }),
  ]);

  // Early morning = before 10:00 Saigon (matches EARLY_DELIVERY_HOUR)
  const earlyTomorrowCount = earlyTomorrowOrders.filter((o) => {
    const m = (o.deliveryTime || "").match(/(\d{1,2})\s*[:hH]/);
    if (!m) return false;
    const h = Number(m[1]);
    return Number.isFinite(h) && h < 10;
  }).length;

  const urgent = productionAlerts.filter(
    (a) => a.severity === "urgent" || a.severity === "critical",
  ).length;

  const stats: FloristWorkStats = {
    cityLabel: input.cityLabel,
    todayYmd,
    tomorrowYmd,
    counts: {
      waiting,
      making,
      ready,
      doneToday,
      urgent,
    },
    earlyTomorrow: earlyTomorrowCount,
    workOrders: workOrders.map((o) => ({
      id: o.id,
      code: o.saleCode || o.reference,
      stage: orderBoardStage(o),
      deliveryTime: o.deliveryTime,
      deliveryDate: o.deliveryDate,
      customerName: o.customerName,
      itemSummary: o.items[0]
        ? `${o.items[0].qty}× ${o.items[0].name}`
        : "—",
    })),
  };

  return { stats, productionAlerts, opsAlerts };
}
