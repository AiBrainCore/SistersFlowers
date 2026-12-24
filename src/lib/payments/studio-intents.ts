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

async function nextRevision(orderId: string, purpose: StudioPayPurpose) {
  const count = await prisma.paymentIntent.count({
    where: { orderId, purpose },
  });
  return count + 1;
}

/** Create or refresh the planned studio VietQR requests. Safe to call again. */
export async function syncStudioPaymentIntents(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      branch: { include: { city: true } },
      paymentIntents: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order || order.source !== "studio") return { ok: true as const };

  const planned = planStudioPayments({
    deliveryTotal: order.deliveryTotal,
    depositRequired: order.depositRequired,
    depositReceived:
      order.paymentStatus === "deposit" || order.paymentStatus === "paid"
        ? order.depositAmount || order.deliveryTotal
        : 0,
    paymentStatus: order.paymentStatus,
    balanceMethod: order.balanceMethod,
  });

  const wanted = new Set(planned.map((row) => `${row.purpose}:${row.amount}`));
  const now = new Date();

  for (const intent of order.paymentIntents) {
    if (intent.status !== "pending") continue;
    const expired = Boolean(intent.expiresAt && intent.expiresAt <= now);
    const stillWanted = wanted.has(`${intent.purpose}:${intent.amount}`);
    if (expired || !stillWanted) {
      await prisma.paymentIntent.update({
        where: { id: intent.id },
        data: { status: expired ? "expired" : "cancelled" },
      });
    }
  }

  if (order.status === "cancelled" || order.paymentStatus === "paid") {
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentSetupError: null },
    });
    return { ok: true as const };
  }

  try {
    for (const row of planned) {
      const current = await prisma.paymentIntent.findFirst({
        where: {
          orderId: order.id,
          purpose: row.purpose,
          amount: row.amount,
          status: "pending",
        },
      });
      if (current?.qrImageUrl) continue;

      const revision = await nextRevision(order.id, row.purpose);
      const transferReference = studioPaymentReference({
        saleCode: order.saleCode,
        orderReference: order.reference,
        purpose: row.purpose,
        revision,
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
      });
    }
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentSetupError: null },
    });
    return { ok: true as const };
  } catch (error) {
    const message = setupErrorMessage(error);
    await prisma.order.update({
      where: { id: order.id },
      data: { paymentSetupError: message },
    });
    return { ok: false as const, error: message };
  }
}

export function activeStudioIntent<
  T extends {
    purpose: string;
    status: string;
    expiresAt: Date | null;
    qrImageUrl: string | null;
  },
>(order: { paymentStatus: string; depositRequired: number; depositAmount: number }, intents: T[]) {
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
