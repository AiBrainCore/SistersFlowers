/**
 * Legacy bulk Regular/Sale dual pricing — retired under ONE PRICE + Promotions.
 * Admin actions redirect with error:"bulk"; this module is a no-op stub so
 * old imports do not crash until call sites are fully removed.
 */

export type BulkPricingResult = {
  matched: number;
  updated: number;
};

export async function bulkSetAbsolutePrices(): Promise<BulkPricingResult> {
  return { matched: 0, updated: 0 };
}

export async function bulkSetFixedPrice(): Promise<BulkPricingResult> {
  return { matched: 0, updated: 0 };
}

export async function bulkMarkupPrices(): Promise<BulkPricingResult> {
  return { matched: 0, updated: 0 };
}

export async function bulkDiscountPrices(): Promise<BulkPricingResult> {
  return { matched: 0, updated: 0 };
}

export async function bulkClearDiscounts(): Promise<BulkPricingResult> {
  return { matched: 0, updated: 0 };
}
