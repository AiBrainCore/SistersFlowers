import { prisma } from "@/lib/db";
import { budgetKeys } from "./money";
import { requireAnimationStudioEnabled } from "./settings";
import { firstShotGenerationPlan } from "./character-canon";
import { statPrivateObject } from "./storage";

export async function listSeriesCards() {
  await requireAnimationStudioEnabled();
  const rows = await prisma.animSeries.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      characters: {
        orderBy: { key: "asc" },
        select: { key: true, nameEn: true, nameVi: true, nameRu: true, nameKo: true, nameZh: true },
      },
      seasons: { select: { _count: { select: { episodes: true } } } },
      assets: {
        where: { mimeType: { startsWith: "image/" } },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { id: true, storageKey: true },
      },
    },
  });
  return Promise.all(rows.map(async (row) => {
    let coverId = "";
    for (const asset of row.assets) {
      try {
        await statPrivateObject(asset.storageKey);
        coverId = asset.id;
        break;
      } catch {
        coverId = "";
      }
    }
    return { ...row, coverId };
  }));
}

export async function studioBudgetSnapshot() {
  const settings = await requireAnimationStudioEnabled();
  const { dayKey, monthKey } = budgetKeys();
  const [day, month, held] = await Promise.all([
    prisma.animBudgetWindow.findUnique({ where: { scope_scopeKey: { scope: "day", scopeKey: dayKey } } }),
    prisma.animBudgetWindow.findUnique({ where: { scope_scopeKey: { scope: "month", scopeKey: monthKey } } }),
    prisma.animBudgetReservation.aggregate({
      where: { status: "held" },
      _sum: { amountMicros: true },
    }),
  ]);
  const spentDay = day?.spentMicros ?? BigInt(0);
  const spentMonth = month?.spentMicros ?? BigInt(0);
  const reservedDay = day?.reservedMicros ?? BigInt(0);
  const reservedMonth = month?.reservedMicros ?? BigInt(0);
  const heldNow = held._sum.amountMicros ?? BigInt(0);
  const remaining = (limit: bigint, spent: bigint, reserved: bigint) => {
    const left = limit - spent - reserved;
    return left > BigInt(0) ? left : BigInt(0);
  };
  const plan = firstShotGenerationPlan();
  return {
    settings,
    spentDay,
    spentMonth,
    reservedNow: heldNow,
    remainingDay: remaining(settings.dayLimitMicros, spentDay, reservedDay),
    remainingMonth: remaining(settings.monthLimitMicros, spentMonth, reservedMonth),
    projectedShotMicros: BigInt(plan.estimates[0]?.estimatedCostMicros || 0),
  };
}
