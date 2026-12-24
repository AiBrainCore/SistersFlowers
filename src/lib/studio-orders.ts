import { prisma } from "@/lib/db";

export const STUDIO_STATUSES = [
  "new",
  "making",
  "ready",
  "delivered",
  "cancelled",
] as const;

export type StudioStatus = (typeof STUDIO_STATUSES)[number];

export const STUDIO_NEXT: Partial<Record<StudioStatus, StudioStatus>> = {
  new: "making",
  making: "ready",
  ready: "delivered",
};

export type PaymentStatus = "unpaid" | "deposit" | "paid" | "cod";

export function canStartMaking(
  paymentStatus: string,
  order?: {
    source?: string;
    depositRequired?: number;
    depositAmount?: number;
  },
) {
  if (
    paymentStatus === "deposit" ||
    paymentStatus === "paid" ||
    paymentStatus === "cod"
  ) {
    return true;
  }
  return (
    order?.source === "studio" &&
    Math.max(0, order.depositRequired || 0) <= 0 &&
    paymentStatus !== "paid"
  );
}

/**
 * Manual studio create must record a commercial commitment:
 * - deposit with amount > 0, or
 * - paid in full, or
 * - COD / trusted deferred (friend, family, pay on pickup/delivery).
 * Plain "unpaid" is not allowed — that is only for web awaiting bank confirmation.
 */
export function validateStudioCreatePayment(input: {
  paymentStatus: string;
  depositAmount: number;
  deliveryTotal: number;
  depositRequired?: number;
  allowNoDeposit?: boolean;
}): { ok: true } | { ok: false; reason: "payment_required" | "deposit_required" | "deposit_permission" } {
  const status = input.paymentStatus;
  const total = Math.max(0, Math.round(input.deliveryTotal || 0));
  const required = Math.max(
    0,
    Math.round(input.depositRequired ?? input.depositAmount ?? 0),
  );
  if (status === "cod") return { ok: true };
  if (required > total) return { ok: false, reason: "deposit_required" };
  if (required <= 0 && !input.allowNoDeposit && status !== "paid") {
    return { ok: false, reason: "deposit_permission" };
  }
  if (status === "paid") return { ok: true };
  if (status === "deposit" || status === "unpaid" || status === "pending") {
    return { ok: true };
  }
  return { ok: false, reason: "payment_required" };
}

export function remainAmount(input: {
  deliveryTotal: number;
  paymentStatus: string;
  depositAmount: number;
}) {
  if (input.paymentStatus === "paid") return 0;
  if (input.paymentStatus === "deposit") {
    return Math.max(0, input.deliveryTotal - Math.max(0, input.depositAmount));
  }
  if (input.paymentStatus === "cod") {
    return Math.max(0, input.deliveryTotal - Math.max(0, input.depositAmount));
  }
  return Math.max(0, input.deliveryTotal - Math.max(0, input.depositAmount));
}

/**
 * Studio / Zalo intake: amount received now → deposit or paid.
 * previousDeposit counts money already recorded.
 */
export function resolveStudioPayment(input: {
  deliveryTotal: number;
  amountReceivedNow: number;
  previousDeposit?: number;
}) {
  const total = Math.max(0, Math.round(input.deliveryTotal));
  const received = Math.max(0, Math.round(input.amountReceivedNow));
  const previous = Math.max(0, Math.round(input.previousDeposit || 0));
  const collected = previous + received;
  if (received <= 0) {
    return {
      ok: false as const,
      paymentStatus: "unpaid" as const,
      depositAmount: previous,
      remain: total - previous,
      collected,
    };
  }
  if (collected >= total) {
    return {
      ok: true as const,
      paymentStatus: "paid" as const,
      depositAmount: previous,
      remain: 0,
      collected: total,
      thisPayment: received,
    };
  }
  return {
    ok: true as const,
    paymentStatus: "deposit" as const,
    depositAmount: collected,
    remain: total - collected,
    collected,
    thisPayment: received,
  };
}

function salePrefix(cityOrBranch: string) {
  const key = cityOrBranch.toLowerCase();
  if (key.includes("danang") || key === "dn") return "DN";
  if (key.includes("dalat") || key === "dl") return "DL";
  return "SF";
}

function yymmdd(d = new Date()) {
  const y = String(d.getFullYear()).slice(-2);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

/**
 * DN/DL-YYMMDD-NNN sale codes shared by web + studio for that city/day.
 * Uses a Postgres advisory lock so concurrent creates cannot mint the same number.
 */
export async function allocateSaleCode(cityOrBranch: string) {
  const prefix = `${salePrefix(cityOrBranch)}-${yymmdd()}`;
  const lockKey = `sf-sale:${prefix}`;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const existing = await tx.order.findMany({
      where: { saleCode: { startsWith: `${prefix}-` } },
      select: { saleCode: true },
    });
    let maxSeq = 0;
    for (const row of existing) {
      const tail = (row.saleCode || "").slice(prefix.length + 1);
      const n = Number(tail);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }

    for (let attempt = 0; attempt < 12; attempt++) {
      const seq = String(maxSeq + 1 + attempt).padStart(3, "0");
      const saleCode = `${prefix}-${seq}`;
      const clash = await tx.order.findUnique({ where: { saleCode } });
      if (!clash) return saleCode;
    }
    return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
  });
}

export function parseStudioLines(raw: string) {
  const lines: { name: string; qty: number; price: number }[] = [];
  for (const row of raw.split("\n")) {
    const trimmed = row.trim();
    if (!trimmed) continue;
    // name | qty | price   OR   name;qty;price
    const parts = trimmed.split(/[|;]/).map((p) => p.trim());
    if (parts.length < 3) continue;
    const name = parts[0];
    const qty = Math.max(1, Number(parts[1]) || 1);
    const price = Math.max(0, Math.round(Number(parts[2]) || 0));
    if (!name || !price) continue;
    lines.push({ name, qty, price });
  }
  return lines;
}
