/** Known legal sellers settle only for their own studio city. */
export const SELLER_CITY_SLUG: Record<string, "danang" | "dalat"> = {
  "tnhh-da-nang": "danang",
  "hkd-da-lat": "dalat",
};

export type PaymentAccountScopeInput = {
  sellerId: string | null | undefined;
  sellerSlug?: string | null;
  citySlug: string | null | undefined;
  branchId: string | null | undefined;
  branch?: {
    id: string;
    sellerId: string | null;
    citySlug: string | null;
  } | null;
};

/**
 * A receiving account must belong to one seller, one city, and that city's studio.
 * City-only or cross-seller rows must not become live VietQR payees.
 */
export function paymentAccountScopeError(
  input: PaymentAccountScopeInput,
): string | null {
  const sellerId = input.sellerId?.trim() || "";
  const citySlug = input.citySlug?.trim() || "";
  const branchId = input.branchId?.trim() || "";
  if (!sellerId) return "seller";
  if (!citySlug) return "city";
  if (!branchId) return "branch";
  if (!input.branch || input.branch.id !== branchId) return "branch";
  if (input.branch.sellerId && input.branch.sellerId !== sellerId) {
    return "seller_branch";
  }
  if (input.branch.citySlug && input.branch.citySlug !== citySlug) {
    return "city_branch";
  }
  const expectedCity = input.sellerSlug
    ? SELLER_CITY_SLUG[input.sellerSlug]
    : undefined;
  if (expectedCity && expectedCity !== citySlug) return "seller_city";
  return null;
}

export function parseAccountSnapshot(raw: string | null | undefined) {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as {
      bankName?: string;
      accountName?: string;
      accountNumber?: string;
      bankCode?: string;
      sellerId?: string | null;
      citySlug?: string | null;
    };
    if (!value || typeof value !== "object") return null;
    return value;
  } catch {
    return null;
  }
}
