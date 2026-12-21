import { calcDeliveryFee, type DeliveryConfig } from "@/lib/delivery";
import {
  getDeliveryConfig,
  listActiveDeliveryZones,
} from "@/lib/delivery-settings";
import { applyFreeDeliveryFee } from "@/lib/free-delivery";

export type CheckoutDeliveryResolution = {
  /** VND fee, 0 for pickup, null when studio must quote */
  fee: number | null;
  quoteOnly: boolean;
  km: number | null;
};

/** Pure: fee from km + city ladder (null = beyond max / must quote). */
export function feeFromKm(
  km: number,
  config: DeliveryConfig,
  quoteOnly = false,
): number | null {
  if (quoteOnly) return null;
  return calcDeliveryFee(km, config);
}

/**
 * Server-authoritative checkout delivery fee.
 * Client-sent deliveryFee is never trusted — only city + zone/km.
 */
export async function resolveCheckoutDelivery(input: {
  fulfillment: "pickup" | "delivery";
  citySlug?: string | null;
  deliveryKm?: number | null;
  deliveryZoneId?: string | null;
  /** Flower subtotal after server repricing. Delivery fee is not included. */
  subtotal?: number | null;
}): Promise<CheckoutDeliveryResolution> {
  if (input.fulfillment === "pickup") {
    return { fee: 0, quoteOnly: false, km: null };
  }

  const config = await getDeliveryConfig(input.citySlug);
  const zones = await listActiveDeliveryZones(input.citySlug);

  const byId = input.deliveryZoneId
    ? zones.find((z) => z.id === input.deliveryZoneId)
    : undefined;

  if (byId) {
    const fee = applyFreeDeliveryFee(feeFromKm(byId.km, config, byId.quoteOnly), {
      citySlug: input.citySlug,
      subtotal: input.subtotal ?? 0,
      km: byId.km,
      fulfillment: input.fulfillment,
      quoteOnly: byId.quoteOnly,
    });
    return {
      fee,
      quoteOnly: byId.quoteOnly || fee == null,
      km: byId.km,
    };
  }

  const km =
    input.deliveryKm != null && Number.isFinite(input.deliveryKm)
      ? Math.max(0, Number(input.deliveryKm))
      : null;

  if (km == null) {
    return { fee: null, quoteOnly: true, km: null };
  }

  const byKm = zones.find((z) => z.km === km);
  const quoteOnly = Boolean(byKm?.quoteOnly);
  const fee = applyFreeDeliveryFee(feeFromKm(km, config, quoteOnly), {
    citySlug: input.citySlug,
    subtotal: input.subtotal ?? 0,
    km,
    fulfillment: input.fulfillment,
    quoteOnly,
  });
  return {
    fee,
    quoteOnly: quoteOnly || fee == null,
    km,
  };
}

/** True when client-displayed fee disagrees with server authority. */
export function deliveryFeeMismatch(
  clientFee: number | null | undefined,
  server: CheckoutDeliveryResolution,
): boolean {
  if (server.quoteOnly || server.fee == null) {
    // Quote path: client should also show null / undefined (not a fake fixed fee).
    return clientFee != null && clientFee !== undefined;
  }
  if (clientFee == null || clientFee === undefined) return true;
  return Math.round(clientFee) !== Math.round(server.fee);
}
