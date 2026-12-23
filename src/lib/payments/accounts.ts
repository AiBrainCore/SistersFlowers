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
 * Pick a receiving account for one legal seller.
 * City or branch match is not enough: the account must belong to that seller.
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
    if (!account.active || !account.verifiedAt) return false;
    if (!account.sellerId || account.sellerId !== input.sellerId) return false;
    if (account.citySlug && input.citySlug && account.citySlug !== input.citySlug) {
      return false;
    }
    if (account.branchId && input.branchId && account.branchId !== input.branchId) {
      return false;
    }
    return true;
  });
  if (!eligible.length) return null;
  return (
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

  if (branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { sellerId: true, city: { select: { slug: true } } },
    });
    citySlug = citySlug || branch?.city.slug || null;
    if (sellerId && branch?.sellerId && sellerId !== branch.sellerId) {
      return null;
    }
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
    where: { active: true, sellerId },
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
  sellerId?: string | null;
}) {
  return Boolean(account.active && account.verifiedAt && account.sellerId);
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
