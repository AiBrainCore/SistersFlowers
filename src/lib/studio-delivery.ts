import { priceDelivery, type DeliveryPricingSettings } from "@/lib/delivery-engine/pricing";
import { readDeliveryQuote } from "@/lib/delivery-engine/quote";

export type StudioDeliverySnapshot = {
  address: string;
  feeVnd: number;
  distanceMeters: number;
  pricingVersion: number;
  lat: number;
  lng: number;
};

export function resolveStudioDeliveryQuote(input: {
  token: string | null | undefined;
  citySlug: string;
  subtotalVnd: number;
  settings: DeliveryPricingSettings;
}):
  | { ok: true; snapshot: StudioDeliverySnapshot }
  | { ok: false; reason: "quote_required" | "unpriced" } {
  const quote = readDeliveryQuote(input.token);
  if (!quote || quote.citySlug !== input.citySlug) {
    return { ok: false, reason: "quote_required" };
  }
  const priced = priceDelivery({
    distanceMeters: quote.distanceMeters,
    subtotalVnd: input.subtotalVnd,
    fulfillment: "delivery",
    settings: input.settings,
  });
  if (!priced.ok || priced.feeVnd == null) {
    return { ok: false, reason: "unpriced" };
  }
  return {
    ok: true,
    snapshot: {
      address: quote.address,
      feeVnd: priced.feeVnd,
      distanceMeters: priced.distanceMeters,
      pricingVersion: input.settings.pricingVersion,
      lat: quote.lat,
      lng: quote.lng,
    },
  };
}

export function repriceSavedStudioDistance(input: {
  distanceMeters: number;
  subtotalVnd: number;
  settings: DeliveryPricingSettings;
}):
  | { ok: true; feeVnd: number; distanceMeters: number; pricingVersion: number }
  | { ok: false; reason: "unpriced" } {
  const priced = priceDelivery({
    distanceMeters: input.distanceMeters,
    subtotalVnd: input.subtotalVnd,
    fulfillment: "delivery",
    settings: input.settings,
  });
  if (!priced.ok || priced.feeVnd == null) {
    return { ok: false, reason: "unpriced" };
  }
  return {
    ok: true,
    feeVnd: priced.feeVnd,
    distanceMeters: priced.distanceMeters,
    pricingVersion: input.settings.pricingVersion,
  };
}
