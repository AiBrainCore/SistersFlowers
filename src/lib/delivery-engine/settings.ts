import { prisma } from "@/lib/db";
import {
  DEFAULT_DELIVERY_ENGINE_SETTINGS,
  type DeliveryPricingSettings,
  type FreeDeliveryMode,
} from "@/lib/delivery-engine/pricing";

export async function getDeliveryEngineSettings(): Promise<
  DeliveryPricingSettings & {
    vehicle: string;
    quoteTtlSeconds: number;
    dailyRequestLimit: number;
  }
> {
  const row = await prisma.deliveryEngineSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
  const mode: FreeDeliveryMode =
    row.freeDeliveryMode === "FREE_WITHIN_RADIUS"
      ? "FREE_WITHIN_RADIUS"
      : "FREE_BASE_DISTANCE";
  return {
    ...DEFAULT_DELIVERY_ENGINE_SETTINGS,
    active: row.active,
    baseDistanceMeters: row.baseDistanceMeters,
    baseFeeVnd: row.baseFeeVnd,
    additionalKmFeeVnd: row.additionalKmFeeVnd,
    freeDeliveryEnabled: row.freeDeliveryEnabled,
    freeDeliveryThresholdVnd: row.freeDeliveryThresholdVnd,
    freeDeliveryDistanceMeters: row.freeDeliveryDistanceMeters,
    freeDeliveryMode: mode,
    roundingStepVnd: row.roundingStepVnd,
    maxDistanceMeters: row.maxDistanceMeters,
    pricingVersion: row.pricingVersion,
    vehicle: row.vehicle === "car" ? "car" : "motorcycle",
    quoteTtlSeconds: row.quoteTtlSeconds,
    dailyRequestLimit: row.dailyRequestLimit,
  };
}

export async function recordDeliveryApiUsage(
  kind: string,
  ok: boolean,
  ms: number,
) {
  const day = new Date().toISOString().slice(0, 10);
  await prisma.deliveryApiUsage.upsert({
    where: { day_kind: { day, kind } },
    update: {
      okCount: ok ? { increment: 1 } : undefined,
      errorCount: ok ? undefined : { increment: 1 },
      totalMs: { increment: Math.max(0, Math.round(ms)) },
    },
    create: {
      day,
      kind,
      okCount: ok ? 1 : 0,
      errorCount: ok ? 0 : 1,
      totalMs: Math.max(0, Math.round(ms)),
    },
  });
}

export async function deliveryApiUsageToday() {
  const day = new Date().toISOString().slice(0, 10);
  return prisma.deliveryApiUsage.findMany({ where: { day } });
}

const BILLABLE_KINDS = new Set(["autocomplete", "place", "reverse", "route"]);

export async function deliveryBudgetExceeded(limit: number) {
  const rows = await deliveryApiUsageToday();
  const used = rows
    .filter((row) => BILLABLE_KINDS.has(row.kind))
    .reduce((sum, row) => sum + row.okCount + row.errorCount, 0);
  return used >= limit;
}
