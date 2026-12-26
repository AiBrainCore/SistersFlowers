import { prisma } from "@/lib/db";
import { createPaymentIntentForOrder } from "@/lib/payments/intents";
import {
  planStudioPayments,
  studioPaymentReference,
  type StudioPayPurpose,
} from "@/lib/studio-payment-plan";

function setupErrorMessage(error: unknown) {
  const code = error instanceof Error ? error.message : "payment_unavailable";
  if (code === "vietqr_account_unavailable") {
    return "No active verified receiving account for this seller.";
  }
  if (code === "payment_method_unavailable") {
    return "VietQR is not available for this city.";
  }
  if (code === "seller_not_ready") {
    return "The seller for this order is not confirmed.";
  }
  return "The payment QR could not be created.";
}

/** Create or refresh planned studio VietQR requests while holding the order lock. */
export async function syncStudioPaymentIntents(orderId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Order" WHERE "id" = ${orderId} FOR NO KEY UPDATE
      `;
      if (!locked.length) return { ok: true as const };
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: {
          branch: { include: { city: true } },
          paymentIntents: { orderBy: { createdAt: "desc" } },
        },
      });
      if (!order || order.source !== "studio") return { ok: true as const };

      const closed =
        order.status === "cancelled" ||
        ["paid", "refunded", "expired", "cod"].includes(order.paymentStatus);
      const planned = closed ? [] : currentStudioPlan(order);
      const now = new Date();
      const kept = new Set<string>();

      for (const intent of order.paymentIntents) {
        if (intent.status !== "pending") continue;
        const expired = Boolean(intent.expiresAt && intent.expiresAt <= now);
        const key = `${intent.purpose}:${intent.amount}`;
        const stillWanted =
          planned.some((row) => row.purpose === intent.purpose && row.amount === intent.amount) &&
          (!intent.sellerId || intent.sellerId === order.sellerId) &&
          !kept.has(key);
        if (expired || !stillWanted) {
          await tx.paymentIntent.update({
            where: { id: intent.id },
            data: { status: expired ? "expired" : "cancelled" },
          });
        } else {
          kept.add(key);
        }
      }

      if (closed) {
        if (order.paymentSetupError) {
          await tx.order.update({ where: { id: order.id }, data: { paymentSetupError: null } });
        }
        return { ok: true as const };
      }

      for (const row of planned) {
        const current = await tx.paymentIntent.findFirst({
          where: {
            orderId: order.id,
            purpose: row.purpose,
            amount: row.amount,
            status: "pending",
          },
        });
        if (current?.qrImageUrl) continue;

        const count = await tx.paymentIntent.count({
          where: { orderId: order.id, purpose: row.purpose },
        });
        const transferReference = studioPaymentReference({
          saleCode: order.saleCode,
          orderReference: order.reference,
          purpose: row.purpose as StudioPayPurpose,
          revision: count + 1,
        });
        await createPaymentIntentForOrder({
          orderId: order.id,
          orderReference: order.reference,
          amount: row.amount,
          method: "vietqr",
          purpose: row.purpose,
          transferReference,
          expiresInHours: 24 * 7,
          citySlug: order.branch?.city.slug,
          branchId: order.branchId,
          locale: order.locale,
        }, tx);
      }
      if (order.paymentSetupError) {
        await tx.order.update({ where: { id: order.id }, data: { paymentSetupError: null } });
      }
      return { ok: true as const };
    }, { timeout: 15000 });
  } catch (error) {
    const message = setupErrorMessage(error instanceof Error ? error.message : "");
    // A concurrent payment or cancellation must not leave a misleading setup error.
    await prisma.order.updateMany({
      where: {
        id: orderId,
        status: { not: "cancelled" },
        paymentStatus: { notIn: ["paid", "refunded", "expired", "cod"] },
      },
      data: { paymentSetupError: message },
    });
    return { ok: false as const, error: message };
  }
}

function currentStudioPlan(order: {
  deliveryTotal: number;
  depositRequired: number;
  depositAmount: number;
  paymentStatus: string;
  balanceMethod: string;
}) {
  return planStudioPayments({
    deliveryTotal: order.deliveryTotal,
    depositRequired: order.depositRequired,
    depositReceived:
      order.paymentStatus === "deposit" || order.paymentStatus === "paid"
        ? order.depositAmount || order.deliveryTotal
        : 0,
    paymentStatus: order.paymentStatus,
    balanceMethod: order.balanceMethod,
  });
}

/** Pending requests that still match the order and can be shown or sent. */
export function visiblePaymentIntents<
  T extends {
    purpose: string;
    status: string;
    expiresAt: Date | null;
    qrImageUrl: string | null;
    amount: number;
    sellerId?: string | null;
  },
>(
  order: {
    source: string;
    status: string;
    paymentStatus: string;
    deliveryTotal: number;
    depositRequired: number;
    depositAmount: number;
    balanceMethod: string;
    sellerId?: string | null;
  },
  intents: T[],
  now = Date.now(),
): T[] {
  if (
    order.status === "cancelled" ||
    ["paid", "refunded", "expired", "cod"].includes(order.paymentStatus)
  ) {
    return [];
  }
  const planned = order.source === "studio" ? currentStudioPlan(order) : null;
  const seen = new Set<string>();
  return intents.filter((intent) => {
    if (
      intent.status !== "pending" ||
      !intent.qrImageUrl ||
      (intent.expiresAt && intent.expiresAt.getTime() <= now)
    ) {
      return false;
    }
    if (intent.sellerId && order.sellerId && intent.sellerId !== order.sellerId) return false;
    if (planned) {
      if (!planned.some((row) => row.purpose === intent.purpose && row.amount === intent.amount)) {
        return false;
      }
    } else if (intent.amount !== order.deliveryTotal) {
      return false;
    }
    if (seen.has(intent.purpose)) return false;
    seen.add(intent.purpose);
    return true;
  });
}

export function activeStudioIntent<
  T extends {
    purpose: string;
    status: string;
    expiresAt: Date | null;
    qrImageUrl: string | null;
  },
>(order: { paymentStatus: string; depositRequired: number; depositAmount: number; status?: string }, intents: T[]) {
  if (
    order.status === "cancelled" ||
    ["paid", "refunded", "expired", "cod"].includes(order.paymentStatus)
  ) {
    return null;
  }
  const now = Date.now();
  const open = intents.filter(
    (intent) =>
      intent.status === "pending" &&
      intent.qrImageUrl &&
      (!intent.expiresAt || intent.expiresAt.getTime() > now),
  );
  const depositDue =
    order.depositRequired > 0 &&
    order.paymentStatus !== "paid" &&
    order.depositAmount < order.depositRequired;
  if (depositDue) {
    return (
      open.find((intent) => intent.purpose === "deposit" || intent.purpose === "full") ||
      null
    );
  }
  return (
    open.find((intent) => intent.purpose === "balance" || intent.purpose === "full") ||
    null
  );
}
