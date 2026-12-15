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
        select: {
          key: true,
          nameEn: true,
          nameVi: true,
          nameRu: true,
          nameKo: true,
          nameZh: true,
        },
      },
      seasons: {
        orderBy: { number: "asc" },
        include: {
          episodes: {
            orderBy: { number: "asc" },
            select: {
              id: true,
              number: true,
              titleEn: true,
              titleVi: true,
              titleRu: true,
              titleKo: true,
              titleZh: true,
              status: true,
              currentScriptVersion: true,
              productions: {
                orderBy: { createdAt: "desc" },
                take: 1,
                select: { status: true, currentStep: true },
              },
            },
          },
        },
      },
      assets: {
        where: { mimeType: { startsWith: "image/" } },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, storageKey: true },
      },
    },
  });
  return Promise.all(rows.map(async (row) => {
    const asset = row.assets[0];
    let coverId = "";
    if (asset) {
      try {
        await statPrivateObject(asset.storageKey);
        coverId = asset.id;
      } catch {
        coverId = "";
      }
    }
    const episodes = row.seasons.flatMap((season) => season.episodes);
    const planned = episodes.filter((episode) => episode.currentScriptVersion === 0 && !episode.productions[0]).length;
    const inProduction = episodes.filter((episode) => {
      const production = episode.productions[0];
      return Boolean(production && production.status !== "completed");
    }).length;
    const completed = episodes.filter((episode) => episode.productions[0]?.status === "completed").length;
    const continueEpisode = episodes.find((episode) => {
      const production = episode.productions[0];
      if (production && production.status !== "completed" && production.status !== "awaiting_script") {
        return true;
      }
      return episode.currentScriptVersion > 0;
    }) || null;
    return {
      ...row,
      coverId,
      episodeCount: episodes.length,
      seasonCount: row.seasons.length,
      plannedCount: planned,
      inProductionCount: inProduction,
      completedCount: completed,
      continueEpisode,
    };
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
