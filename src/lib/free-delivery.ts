/** Da Nang free delivery: flower subtotal from this amount, up to this distance. */
export const FREE_DELIVERY_CITY = "danang";
export const FREE_DELIVERY_MIN_SUBTOTAL_VND = 2_000_000;
export const FREE_DELIVERY_MAX_KM = 3;

export function freeDeliveryRemaining(subtotal: number) {
  return Math.max(0, FREE_DELIVERY_MIN_SUBTOTAL_VND - Math.round(subtotal || 0));
}

export function qualifiesForFreeDelivery(input: {
  citySlug?: string | null;
  subtotal: number;
  km?: number | null;
  fulfillment?: string | null;
  quoteOnly?: boolean;
}) {
  if (input.fulfillment === "pickup") return false;
  if (input.quoteOnly) return false;
  if ((input.citySlug || "").trim() !== FREE_DELIVERY_CITY) return false;
  if (Math.round(input.subtotal || 0) < FREE_DELIVERY_MIN_SUBTOTAL_VND) {
    return false;
  }
  if (input.km == null || !Number.isFinite(input.km)) return false;
  return input.km <= FREE_DELIVERY_MAX_KM;
}

export function applyFreeDeliveryFee(
  fee: number | null,
  input: {
    citySlug?: string | null;
    subtotal: number;
    km?: number | null;
    fulfillment?: string | null;
    quoteOnly?: boolean;
  },
) {
  if (fee == null) return null;
  return qualifiesForFreeDelivery(input) ? 0 : fee;
}
