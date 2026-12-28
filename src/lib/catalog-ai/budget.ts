import { prisma } from "@/lib/db";

export type PauseReason = "auth" | "quota" | "model" | "rate_limit";

const PAUSE_MS: Record<PauseReason, number> = {
  auth: 60 * 60 * 1000,
  quota: 60 * 60 * 1000,
  model: 60 * 60 * 1000,
  rate_limit: 5 * 60 * 1000,
};

/** Thrown when the whole queue must stop without charging the product an attempt. */
export class CatalogAiHalt extends Error {
  constructor(
    readonly reason: PauseReason | "daily_limit",
    message: string,
  ) {
    super(message);
  }
}

function positive(raw: string | undefined, fallback: number) {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function budgetLimits() {
  return {
    costMicros: Math.round(positive(process.env.CATALOG_AI_DAILY_BUDGET_USD, 1) * 1_000_000),
    requests: Math.floor(positive(process.env.CATALOG_AI_DAILY_REQUEST_LIMIT, 400)),
  };
}

export function budgetDay(now = new Date()) {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** gpt-6-luna list prices: $0.10 input and $0.50 output per million tokens. */
export function estimateCostMicros(inputTokens: number, outputTokens: number) {
  return Math.ceil(inputTokens * 0.1 + outputTokens * 0.5);
}

export async function activePause(now = new Date()) {
  const control = await prisma.catalogAiControl.findUnique({ where: { id: "default" } });
  if (!control?.pausedUntil || control.pausedUntil <= now) return null;
  return { until: control.pausedUntil, reason: control.pauseReason || "auth", detail: control.pauseDetail || "" };
}

export async function pauseQueue(reason: PauseReason, detail: string, now = new Date()) {
  const data = {
    pausedUntil: new Date(now.getTime() + PAUSE_MS[reason]),
    pauseReason: reason,
    pauseDetail: detail.slice(0, 300),
  };
  await prisma.catalogAiControl.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
}

export async function resumeQueue() {
  await prisma.catalogAiControl.updateMany({
    where: { id: "default" },
    data: { pausedUntil: null, pauseReason: null, pauseDetail: null },
  });
}

export async function usageToday(now = new Date()) {
  const day = budgetDay(now);
  const row = await prisma.catalogAiUsage.findUnique({ where: { day } });
  return {
    day,
    requests: row?.requests || 0,
    costMicros: row?.costMicros || 0,
    limits: budgetLimits(),
  };
}

export async function assertQueueOpen(now = new Date()) {
  const pause = await activePause(now);
  if (pause) throw new CatalogAiHalt(pause.reason as PauseReason, pause.detail || pause.reason);
  const usage = await usageToday(now);
  if (usage.requests >= usage.limits.requests || usage.costMicros >= usage.limits.costMicros) {
    throw new CatalogAiHalt("daily_limit", "Daily catalog AI limit reached");
  }
}

/** Reserve one request and its worst-case cost before calling the model. */
export async function reserveRequest(maxOutputTokens: number, now = new Date()) {
  const pause = await activePause(now);
  if (pause) throw new CatalogAiHalt(pause.reason as PauseReason, pause.detail || pause.reason);
  const day = budgetDay(now);
  const reserved = estimateCostMicros(4000, maxOutputTokens);
  const limits = budgetLimits();
  await prisma.catalogAiUsage.createMany({ data: [{ day }], skipDuplicates: true });
  const updated = await prisma.$executeRaw`
    UPDATE "CatalogAiUsage"
    SET "requests" = "requests" + 1, "costMicros" = "costMicros" + ${reserved}, "updatedAt" = NOW()
    WHERE "day" = ${day}
      AND "requests" < ${limits.requests}
      AND "costMicros" + ${reserved} <= ${limits.costMicros}`;
  if (updated !== 1) throw new CatalogAiHalt("daily_limit", "Daily catalog AI limit reached");
  return { day, reserved };
}

export async function settleRequest(
  reservation: { day: string; reserved: number },
  usage: { inputTokens: number; outputTokens: number } | null,
) {
  const actual = usage ? estimateCostMicros(usage.inputTokens, usage.outputTokens) : 0;
  await prisma.catalogAiUsage.update({
    where: { day: reservation.day },
    data: {
      inputTokens: { increment: usage?.inputTokens || 0 },
      outputTokens: { increment: usage?.outputTokens || 0 },
      costMicros: { increment: actual - reservation.reserved },
    },
  });
}

export function classifyApiError(status: number, code: string, message: string): PauseReason | null {
  const text = `${code} ${message}`.toLowerCase();
  if (status === 401 || status === 403 || code === "invalid_api_key") return "auth";
  if (status === 402 || /insufficient_quota|billing|exceeded your current quota|credit balance/.test(text)) return "quota";
  if (code === "model_not_found" || (status === 404 && /model/.test(text))) return "model";
  if (status === 429) return "rate_limit";
  return null;
}
