import { prisma } from "@/lib/db";
import {
  PAYMENT_METHODS,
  type PaymentMethodDef,
  type PaymentMethodId,
} from "@/lib/payments/methods";
import {
  accountIsLive,
  pickSellerPaymentAccount,
} from "@/lib/payments/accounts";
import { sellerIsReady } from "@/lib/sellers";
import { payosConfigured } from "@/lib/payments/payos";

export type PaymentMethodView = PaymentMethodDef & {
  enabled: boolean;
  comingSoon: boolean;
  selectable: boolean;
  reason?: string;
};

async function settingsMap() {
  const rows = await prisma.paymentMethodSetting.findMany();
  return new Map(rows.map((r) => [r.methodId, r]));
}

/** Ensure DB rows exist for catalog methods (idempotent). */
export async function ensurePaymentMethodSettings() {
  for (const m of PAYMENT_METHODS) {
    await prisma.paymentMethodSetting.upsert({
      where: { methodId: m.id },
      create: {
        methodId: m.id,
        enabled: m.defaultEnabled,
        comingSoon: m.defaultComingSoon,
        sortOrder: m.sortOrder,
      },
      update:
        m.id === "whatsapp" || m.id === "cod" || m.id === "cash_pickup"
          ? {
              // WhatsApp is chat, not payment. Cash/COD stay off online (no-shows / unpaid work).
              enabled: false,
              comingSoon: false,
              sortOrder: m.sortOrder,
            }
          : m.provider === "stub"
            ? {
                // Wallets/cards stay Soon until a real adapter exists (admin cannot “enable” a stub).
                enabled: false,
                comingSoon: true,
                sortOrder: m.sortOrder,
              }
            : { sortOrder: m.sortOrder },
    });
  }
}

/**
 * Read the seller already linked to a city's primary studio.
 * Payment method listing must not repair seller links or write settings.
 */
async function readSellerForCity(citySlug: string) {
  const branch = await prisma.branch.findFirst({
    where: { city: { slug: citySlug }, isPrimary: true },
    select: { seller: true },
  });
  return branch?.seller ?? null;
}

async function vietqrAccountReady(citySlug: string | null | undefined) {
  if (!citySlug) {
    const live = await prisma.paymentAccount.count({
      where: {
        active: true,
        verifiedAt: { not: null },
        OR: [
          { sellerId: { not: null } },
          { citySlug: { not: null } },
          { branchId: { not: null } },
        ],
      },
    });
    return { sellerReady: false, vietqrReady: live > 0 };
  }
  const seller = await readSellerForCity(citySlug);
  if (!sellerIsReady(seller) || !seller) return { sellerReady: false, vietqrReady: false };
  const accounts = await prisma.paymentAccount.findMany({
    where: { active: true, sellerId: seller.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });
  const account = pickSellerPaymentAccount(accounts, {
    sellerId: seller.id,
    citySlug,
  });
  return {
    sellerReady: true,
    vietqrReady: Boolean(account && accountIsLive(account)),
  };
}

/** One-shot: turn on VietQR only; keep unfinished methods Soon. Safe to re-run. */
export async function applyStorefrontPaymentDefaults() {
  await ensurePaymentMethodSettings();
  await prisma.paymentMethodSetting.update({
    where: { methodId: "vietqr" },
    data: { enabled: true, comingSoon: false },
  });
  for (const m of PAYMENT_METHODS) {
    if (
      m.provider === "stub" ||
      m.id === "payos" ||
      m.id === "whatsapp" ||
      m.id === "cod" ||
      m.id === "cash_pickup"
    ) {
      await prisma.paymentMethodSetting.update({
        where: { methodId: m.id },
        data: {
          enabled: false,
          comingSoon:
            m.id !== "whatsapp" && m.id !== "cod" && m.id !== "cash_pickup",
        },
      });
    }
  }
}

export async function listPaymentMethodsForDisplay(input?: {
  citySlug?: string | null;
}): Promise<PaymentMethodView[]> {
  // Reads use stored settings. Missing rows fall back to catalog defaults
  // and are created only by ensurePaymentMethodSettings on admin writes.
  const [settings, accountState] = await Promise.all([
    settingsMap(),
    vietqrAccountReady(input?.citySlug),
  ]);
  const { vietqrReady, sellerReady } = accountState;
  const payosReady = payosConfigured() && sellerReady;

  return PAYMENT_METHODS.map((m) => {
    const s = settings.get(m.id);
    const enabled = s?.enabled ?? m.defaultEnabled;
    const comingSoon = s?.comingSoon ?? m.defaultComingSoon;
    let selectable = enabled && !comingSoon;
    let reason: string | undefined;

    if (m.id === "vietqr") {
      if (!vietqrReady) {
        selectable = false;
        reason = "account_not_verified";
      }
    }
    if (m.id === "payos") {
      if (!payosReady) {
        selectable = false;
        reason = "provider_not_configured";
      }
    }
    if (m.provider === "stub") {
      selectable = false;
    }
    // Never offer WhatsApp as a payment method at checkout.
    if (m.id === "whatsapp") {
      selectable = false;
      reason = "chat_not_payment";
    }

    return {
      ...m,
      enabled,
      comingSoon: comingSoon || m.provider === "stub",
      selectable,
      reason,
      sortOrder: s?.sortOrder ?? m.sortOrder,
    };
  }).sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function isMethodSelectable(
  methodId: PaymentMethodId | string,
  citySlug?: string | null,
) {
  const list = await listPaymentMethodsForDisplay({ citySlug });
  return Boolean(list.find((m) => m.id === methodId)?.selectable);
}
