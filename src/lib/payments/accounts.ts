import { prisma } from "@/lib/db";
import { sellerForCity, sellerIsReady } from "@/lib/sellers";

export type PaymentAccountCandidate = {
  id: string;
  sellerId: string | null;
  branchId: string | null;
  citySlug: string | null;
  isDefault: boolean;
  active: boolean;
  verifiedAt: Date | null;
};

/**
 * Pick a receiving account for one seller.
 * A global account, or an account for another city or seller, is never used.
 */
export function pickSellerPaymentAccount<T extends PaymentAccountCandidate>(
  accounts: T[],
  input: {
    sellerId: string;
    citySlug?: string | null;
    branchId?: string | null;
  },
): T | null {
  const eligible = accounts.filter((account) => {
    if (!account.active) return false;
    if (account.sellerId && account.sellerId !== input.sellerId) return false;
    if (account.sellerId === input.sellerId) return true;
    if (input.branchId && account.branchId === input.branchId) return true;
    if (input.citySlug && account.citySlug === input.citySlug) return true;
    return false;
  });
  if (!eligible.length) return null;
  return (
    eligible.find((account) => account.sellerId === input.sellerId && account.isDefault) ||
    eligible.find((account) => account.sellerId === input.sellerId) ||
    eligible.find((account) => account.isDefault) ||
    eligible[0] ||
    null
  );
}

export async function resolvePaymentAccount(input?: {
  citySlug?: string | null;
  branchId?: string | null;
  sellerId?: string | null;
}) {
  let citySlug = input?.citySlug || null;
  const branchId = input?.branchId || null;
  let sellerId = input?.sellerId || null;

  if ((!citySlug || !sellerId) && branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { sellerId: true, city: { select: { slug: true } } },
    });
    citySlug = citySlug || branch?.city.slug || null;
    sellerId = sellerId || branch?.sellerId || null;
  }

  if (!sellerId && citySlug) {
    const seller = await sellerForCity(citySlug);
    sellerId = seller?.id || null;
    if (!sellerIsReady(seller)) return null;
  } else if (sellerId) {
    const seller = await prisma.seller.findUnique({ where: { id: sellerId } });
    if (!sellerIsReady(seller)) return null;
  } else {
    return null;
  }

  const accounts = await prisma.paymentAccount.findMany({
    where: { active: true },
    orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
  });

  return pickSellerPaymentAccount(accounts, {
    sellerId: sellerId!,
    citySlug,
    branchId,
  });
}

export function accountIsLive(account: {
  active: boolean;
  verifiedAt: Date | null;
}) {
  return Boolean(account.active && account.verifiedAt);
}

export function snapshotAccount(account: {
  id: string;
  label: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
  holderType: string;
  citySlug: string | null;
  sellerId?: string | null;
}) {
  return JSON.stringify({
    id: account.id,
    label: account.label,
    bankCode: account.bankCode,
    bankName: account.bankName,
    accountNumber: account.accountNumber,
    accountName: account.accountName,
    holderType: account.holderType,
    citySlug: account.citySlug,
    sellerId: account.sellerId || null,
  });
}
