import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { BudgetExceededError, AnimationStudioError, LeaseLostError } from "./errors";
import { budgetKeys } from "./money";

type Tx = Prisma.TransactionClient;

async function ensureWindow(tx: Tx, scope: string, scopeKey: string) {
  const id = `${scope}:${scopeKey}`;
  await tx.$executeRaw`
    INSERT INTO "AnimBudgetWindow" ("id", "scope", "scopeKey", "reservedMicros", "spentMicros", "updatedAt")
    VALUES (${id}, ${scope}, ${scopeKey}, 0, 0, NOW())
    ON CONFLICT ("id") DO NOTHING
  `;
  return id;
}

async function lockWindow(tx: Tx, id: string) {
  const rows = await tx.$queryRaw<
    Array<{ id: string; reservedMicros: bigint; spentMicros: bigint }>
  >`
    SELECT "id", "reservedMicros", "spentMicros"
    FROM "AnimBudgetWindow"
    WHERE "id" = ${id}
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) throw new AnimationStudioError("budget_window_missing");
  return {
    id: row.id,
    reservedMicros: BigInt(row.reservedMicros),
    spentMicros: BigInt(row.spentMicros),
  };
}

async function lockReservation(tx: Tx, jobId: string) {
  const rows = await tx.$queryRaw<
    Array<{
      id: string;
      jobId: string;
      episodeId: string;
      amountMicros: bigint;
      capturedMicros: bigint;
      status: string;
      dayKey: string;
      monthKey: string;
    }>
  >`
    SELECT "id", "jobId", "episodeId", "amountMicros", "capturedMicros", "status", "dayKey", "monthKey"
    FROM "AnimBudgetReservation"
    WHERE "jobId" = ${jobId}
    FOR UPDATE
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    amountMicros: BigInt(row.amountMicros),
    capturedMicros: BigInt(row.capturedMicros),
  };
}

async function lockJob(tx: Tx, jobId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string; status: string; claimToken: string | null }>>`
    SELECT "id", "status", "claimToken"
    FROM "AnimJob"
    WHERE "id" = ${jobId}
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

function assertFits(
  scope: string,
  reserved: bigint,
  spent: bigint,
  amount: bigint,
  limit: bigint,
) {
  if (reserved + spent + amount > limit) throw new BudgetExceededError(scope);
}

async function loadSettings(db: PrismaClient | Tx) {
  return db.animStudioSetting.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });
}

/**
 * Reserve integer USD micro-units for one job.
 * Window rows are locked in month → day → episode order to avoid deadlocks.
 * Repeating the same job id returns the existing hold.
 */
export async function reserveBudget(input: {
  jobId: string;
  episodeId: string;
  amountMicros: bigint;
  now?: Date;
  db?: PrismaClient;
}) {
  if (input.amountMicros < BigInt(0)) throw new AnimationStudioError("invalid_amount");
  const db = input.db ?? prisma;
  const settings = await loadSettings(db);
  const { dayKey, monthKey } = budgetKeys(input.now);

  return db.$transaction(async (tx) => {
    const existing = await tx.animBudgetReservation.findUnique({ where: { jobId: input.jobId } });
    if (existing) return existing;

    const monthId = await ensureWindow(tx, "month", monthKey);
    const dayId = await ensureWindow(tx, "day", dayKey);
    const episodeWindowId = await ensureWindow(tx, "episode", input.episodeId);

    const month = await lockWindow(tx, monthId);
    const day = await lockWindow(tx, dayId);
    const episode = await lockWindow(tx, episodeWindowId);

    const raced = await tx.animBudgetReservation.findUnique({ where: { jobId: input.jobId } });
    if (raced) return raced;

    assertFits("month", month.reservedMicros, month.spentMicros, input.amountMicros, settings.monthLimitMicros);
    assertFits("day", day.reservedMicros, day.spentMicros, input.amountMicros, settings.dayLimitMicros);
    assertFits(
      "episode",
      episode.reservedMicros,
      episode.spentMicros,
      input.amountMicros,
      settings.episodeLimitMicros,
    );

    await tx.animBudgetWindow.update({
      where: { id: monthId },
      data: { reservedMicros: month.reservedMicros + input.amountMicros },
    });
    await tx.animBudgetWindow.update({
      where: { id: dayId },
      data: { reservedMicros: day.reservedMicros + input.amountMicros },
    });
    await tx.animBudgetWindow.update({
      where: { id: episodeWindowId },
      data: { reservedMicros: episode.reservedMicros + input.amountMicros },
    });

    return tx.animBudgetReservation.create({
      data: {
        jobId: input.jobId,
        episodeId: input.episodeId,
        amountMicros: input.amountMicros,
        status: "held",
        dayKey,
        monthKey,
      },
    });
  });
}

async function adjustWindows(
  tx: Tx,
  reservation: { episodeId: string; dayKey: string; monthKey: string; amountMicros: bigint },
  mode: "capture" | "release",
  captured: bigint,
) {
  const ids = [
    `month:${reservation.monthKey}`,
    `day:${reservation.dayKey}`,
    `episode:${reservation.episodeId}`,
  ];
  for (const id of ids) {
    const window = await lockWindow(tx, id);
    if (window.reservedMicros < reservation.amountMicros) {
      throw new AnimationStudioError("budget_accounting_corrupt");
    }
    const nextReserved = window.reservedMicros - reservation.amountMicros;
    const nextSpent = mode === "capture" ? window.spentMicros + captured : window.spentMicros;
    await tx.animBudgetWindow.update({
      where: { id },
      data: {
        reservedMicros: nextReserved,
        spentMicros: nextSpent,
      },
    });
  }
}

export async function captureBudget(
  jobId: string,
  actualMicros: bigint,
  db: PrismaClient = prisma,
  guard?: { claimToken: string },
) {
  if (actualMicros < BigInt(0)) throw new AnimationStudioError("invalid_amount");
  return db.$transaction(async (tx) => {
    const job = await lockJob(tx, jobId);
    if (!job) throw new AnimationStudioError("not_found");
    if (guard && (job.claimToken !== guard.claimToken || job.status === "cancelled")) {
      throw new LeaseLostError();
    }
    if (job.status === "cancelled") {
      const current = await tx.animBudgetReservation.findUnique({ where: { jobId } });
      return current;
    }
    const reservation = await lockReservation(tx, jobId);
    if (!reservation) throw new AnimationStudioError("reservation_missing");
    if (reservation.status !== "held") return reservation;
    if (actualMicros > reservation.amountMicros) {
      throw new AnimationStudioError("actual_exceeds_reservation");
    }
    await adjustWindows(tx, reservation, "capture", actualMicros);
    return tx.animBudgetReservation.update({
      where: { id: reservation.id },
      data: { status: "captured", capturedMicros: actualMicros },
    });
  });
}

/** Record the verified provider amount, including an overrun above the reservation. */
export async function captureBudgetAllowingOverrun(jobId: string, actualMicros: bigint) {
  if (actualMicros < BigInt(0)) throw new AnimationStudioError("invalid_amount");
  return prisma.$transaction(async (tx) => {
    const reservation = await lockReservation(tx, jobId);
    if (!reservation) throw new AnimationStudioError("reservation_missing");
    if (reservation.status !== "held") return reservation;
    if (actualMicros <= reservation.amountMicros) {
      await adjustWindows(tx, reservation, "capture", actualMicros);
    } else {
      const ids = [
        `month:${reservation.monthKey}`,
        `day:${reservation.dayKey}`,
        `episode:${reservation.episodeId}`,
      ];
      for (const id of ids) {
        const window = await lockWindow(tx, id);
        if (window.reservedMicros < reservation.amountMicros) {
          throw new AnimationStudioError("budget_accounting_corrupt");
        }
        await tx.animBudgetWindow.update({
          where: { id },
          data: {
            reservedMicros: window.reservedMicros - reservation.amountMicros,
            spentMicros: window.spentMicros + actualMicros,
          },
        });
      }
    }
    return tx.animBudgetReservation.update({
      where: { id: reservation.id },
      data: { status: "captured", capturedMicros: actualMicros },
    });
  });
}

export async function releaseBudget(
  jobId: string,
  db: PrismaClient = prisma,
  guard?: { claimToken: string },
) {
  return db.$transaction(async (tx) => {
    if (guard) {
      const job = await lockJob(tx, jobId);
      if (!job || job.claimToken !== guard.claimToken) throw new LeaseLostError();
    }
    const reservation = await lockReservation(tx, jobId);
    if (!reservation || reservation.status !== "held") return reservation;
    await adjustWindows(tx, reservation, "release", BigInt(0));
    return tx.animBudgetReservation.update({
      where: { id: reservation.id },
      data: { status: "released" },
    });
  });
}
