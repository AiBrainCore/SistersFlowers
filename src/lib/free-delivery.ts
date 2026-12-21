/** Free delivery: flower subtotal from this amount, within this distance, both cities. */
export const FREE_DELIVERY_MIN_SUBTOTAL_VND = 1_000_000;
export const FREE_DELIVERY_MAX_KM = 5;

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
  const city = (input.citySlug || "").trim();
  if (city !== "danang" && city !== "dalat") return false;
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
