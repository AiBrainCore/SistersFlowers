import { randomBytes } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  accountIsLive,
  resolvePaymentAccount,
  snapshotAccount,
} from "@/lib/payments/accounts";
import { isMethodSelectable } from "@/lib/payments/catalog";
import {
  buildVietQrImageUrl,
  vietQrTransferContent,
} from "@/lib/payments/vietqr";
import { createPayosPaymentLink } from "@/lib/payments/payos";

export function makeTrackingToken() {
  return randomBytes(24).toString("base64url");
}

export async function createPaymentIntentForOrder(input: {
  orderId: string;
  orderReference: string;
  amount: number;
  method: string;
  citySlug?: string | null;
  branchId?: string | null;
  locale?: string;
  siteUrl?: string;
  /** Shop checkout stays on the original full-payment key. */
  purpose?: "full" | "deposit" | "balance";
  transferReference?: string;
  expiresInHours?: number;
}, db: Prisma.TransactionClient = prisma) {
  const amount = Math.max(0, Math.round(input.amount));
  const method = input.method || "whatsapp";
  const purpose = input.purpose || "full";

  if (method === "whatsapp") {
    return null;
  }

  const selectable = await isMethodSelectable(method, input.citySlug);
  if (!selectable) {
    throw new Error("payment_method_unavailable");
  }

  const orderSeller = await db.order.findUnique({
    where: { id: input.orderId },
    select: { sellerId: true, branchId: true, status: true, paymentStatus: true },
  });
  if (!orderSeller?.sellerId) {
    throw new Error("seller_not_ready");
  }
  if (
    orderSeller.status === "cancelled" ||
    ["paid", "refunded", "expired", "cod"].includes(orderSeller.paymentStatus)
  ) {
    throw new Error("payment_intent_not_current");
  }
  if (amount <= 0) {
    throw new Error("payment_intent_not_current");
  }

  const studioReference = (input.transferReference || "").trim();
  const idempotencyKey =
    purpose === "full" && !studioReference
      ? `order:${input.orderId}:method:${method}:amt:${amount}:v1`
      : `order:${input.orderId}:method:${method}:purpose:${purpose}:amt:${amount}:ref:${studioReference || "shop"}:v2`;
  const existing = await db.paymentIntent.findUnique({
    where: { idempotencyKey },
  });
  if (existing && purpose === "full" && !studioReference) {
    return existing;
  }
  if (existing && existing.status === "pending") {
    return existing;
  }
  if (existing) {
    throw new Error("payment_intent_closed");
  }

  // Cancel older pending intents for this order, method, and purpose only.
  // A deposit QR and a balance QR must be able to stay open together.
  await db.paymentIntent.updateMany({
    where: {
      orderId: input.orderId,
      method,
      purpose,
      status: "pending",
    },
    data: { status: "cancelled" },
  });

  if (method === "vietqr") {
    const account = await resolvePaymentAccount({
      citySlug: input.citySlug,
      branchId: input.branchId,
      sellerId: orderSeller?.sellerId,
    });
    if (
      !account ||
      !accountIsLive(account) ||
      account.sellerId !== orderSeller.sellerId
    ) {
      throw new Error("vietqr_account_unavailable");
    }
    const reference = (
      input.transferReference || vietQrTransferContent(input.orderReference)
    ).slice(0, 25);
    const qrImageUrl = buildVietQrImageUrl({
      account: {
        bankCode: account.bankCode,
        accountNumber: account.accountNumber,
        accountName: account.accountName,
      },
      amount,
      addInfo: reference,
    });
    const hours = input.expiresInHours && input.expiresInHours > 0 ? input.expiresInHours : 24;
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * hours);

    return db.paymentIntent.create({
      data: {
        orderId: input.orderId,
        provider: "vietqr",
        method: "vietqr",
        purpose,
        amount,
        status: "pending",
        reference,
        idempotencyKey,
        accountId: account.id,
        sellerId: orderSeller.sellerId,
        accountSnapshot: snapshotAccount(account),
        qrImageUrl,
        expiresAt,
      },
    });
  }

  if (method === "payos") {
    if (!orderSeller?.sellerId) {
      throw new Error("seller_not_ready");
    }
    const orderCode = Number.parseInt(
      Date.now().toString().slice(-9),
      10,
    );
    const site = (input.siteUrl || process.env.NEXT_PUBLIC_SITE_URL || "").replace(
      /\/$/,
      "",
    );
    const payos = await createPayosPaymentLink({
      orderCode,
      amount,
      description: input.orderReference.slice(0, 25),
      returnUrl: `${site}/order/pay/return`,
      cancelUrl: `${site}/checkout`,
    });
    if (!payos.ok) {
      throw new Error(payos.error);
    }
    return db.paymentIntent.create({
      data: {
        orderId: input.orderId,
        provider: "payos",
        method: "payos",
        amount,
        status: "pending",
        reference: String(payos.orderCode),
        idempotencyKey,
        providerPaymentId: payos.paymentLinkId,
        checkoutUrl: payos.checkoutUrl,
        expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 2),
      },
    });
  }

  // cash / cod — intent not required; staff marks payment later
  return null;
}

export async function markIntentPaid(input: {
  intentId: string;
  actor?: string;
  note?: string;
}) {
  const { markIntentPaidAndAdvance } = await import(
    "@/lib/payments/confirm-flow"
  );
  const result = await markIntentPaidAndAdvance(input);
  return result.intent;
}
