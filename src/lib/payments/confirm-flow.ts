import { prisma } from "@/lib/db";

/** Fulfillment statuses that should move to "confirmed" once money is verified. */
const ADVANCE_ON_PAID = new Set(["new", "awaiting_payment"]);

/**
 * Studio confirmed money arrived (bank app / statement). Marks intent+order paid
 * and advances fulfillment to "confirmed" when the order was waiting on payment.
 * Guests do not self-report payment — staff Confirm paid is the only path.
 */
export async function markIntentPaidAndAdvance(input: {
  intentId: string;
  actor?: string;
  note?: string;
}) {
  const intent = await prisma.paymentIntent.findUnique({
    where: { id: input.intentId },
    include: { order: true },
  });
  if (!intent) throw new Error("intent_not_found");
  if (intent.status === "paid") {
    return { intent, advancedTo: null as string | null, alreadyPaid: true };
  }

  const now = new Date();
  const shouldAdvance = ADVANCE_ON_PAID.has(intent.order.status);
  const toFulfillment = shouldAdvance ? "confirmed" : intent.order.status;

  const alreadyConfirmed = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${intent.orderId} FOR NO KEY UPDATE`;
    const currentIntent = await tx.paymentIntent.findUniqueOrThrow({ where: { id: intent.id } });
    if (currentIntent.status === "paid") return true;
    const currentOrder = await tx.order.findUniqueOrThrow({ where: { id: intent.orderId } });
    if (currentOrder.paymentStatus === "paid") return true;

    const advance = ADVANCE_ON_PAID.has(currentOrder.status);
    await tx.order.update({
      where: { id: intent.orderId },
      data: {
        paymentStatus: "paid",
        // Verified payment → board Waiting (no separate Accept step).
        acknowledgedAt: currentOrder.acknowledgedAt || now,
        ...(advance ? { status: "confirmed" } : {}),
      },
    });
    await tx.paymentIntent.update({
      where: { id: intent.id },
      data: { status: "paid", paidAt: now },
    });
    await tx.orderPayment.create({
      data: {
        orderId: intent.orderId,
        kind: "full",
        method: intent.method,
        amount: intent.amount,
        note: input.note || `Confirmed ${intent.reference}`,
        seenAt: now,
      },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: intent.orderId,
        fromStatus: currentOrder.paymentStatus,
        toStatus: "paid",
        note: input.note || "Payment confirmed",
        actor: input.actor || "admin",
      },
    });
    if (advance) {
      await tx.orderStatusHistory.create({
        data: {
          orderId: intent.orderId,
          fromStatus: currentOrder.status,
          toStatus: "confirmed",
          note: "Auto-advanced after payment confirmed — ready for production",
          actor: input.actor || "admin",
        },
      });
    }
    return false;
  });
  if (alreadyConfirmed) {
    const current = await prisma.paymentIntent.findUniqueOrThrow({ where: { id: intent.id } });
    return { intent: current, alreadyPaid: true, advancedTo: null };
  }

  // Workshop registrations linked to this order become confirmed seats.
  try {
    const { confirmRegistrationFromOrder } = await import(
      "@/lib/workshops/register"
    );
    await confirmRegistrationFromOrder(intent.orderId);
  } catch {
    /* non-workshop orders ignore */
  }

  const updated = await prisma.paymentIntent.findUniqueOrThrow({
    where: { id: intent.id },
  });
  return {
    intent: updated,
    advancedTo: shouldAdvance ? toFulfillment : null,
    alreadyPaid: false,
  };
}
