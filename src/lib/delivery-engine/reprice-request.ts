import { deliveryEngineV2Enabled } from "@/lib/delivery-engine/flag";
import { priceDelivery } from "@/lib/delivery-engine/pricing";
import { readDeliveryQuote, signDeliveryQuote } from "@/lib/delivery-engine/quote";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";

/** Recalculate the fee from a saved distance. Does not call VIETMAP. */
export async function repriceDeliveryQuote(input: {
  token?: string;
  subtotalVnd: number;
  citySlug?: string;
}): Promise<
  | {
      ok: true;
      status: 200;
      body: {
        token: string;
        feeVnd: number;
        distanceMeters: number;
        freeApplied: boolean;
        citySlug: string;
      };
    }
  | { ok: false; status: number; body: { error: string } }
> {
  if (!deliveryEngineV2Enabled()) {
    return { ok: false, status: 404, body: { error: "disabled" } };
  }
  const quote = readDeliveryQuote(input.token);
  if (!quote) {
    return { ok: false, status: 409, body: { error: "quote_expired" } };
  }
  if (input.citySlug && quote.citySlug !== input.citySlug) {
    return { ok: false, status: 409, body: { error: "city_mismatch" } };
  }
  const settings = await getDeliveryEngineSettings();
  const subtotalVnd = Math.round(Number(input.subtotalVnd) || 0);
  const priced = priceDelivery({
    distanceMeters: quote.distanceMeters,
    subtotalVnd,
    fulfillment: "delivery",
    settings,
  });
  if (!priced.ok || priced.feeVnd == null) {
    return {
      ok: false,
      status: 422,
      body: { error: priced.reason || "unpriced" },
    };
  }
  const token = signDeliveryQuote({
    ...quote,
    feeVnd: priced.feeVnd,
    subtotalVnd,
    pricingVersion: settings.pricingVersion,
    exp: Date.now() + settings.quoteTtlSeconds * 1000,
  });
  return {
    ok: true,
    status: 200,
    body: {
      token,
      feeVnd: priced.feeVnd,
      distanceMeters: priced.distanceMeters,
      freeApplied: priced.freeApplied,
      citySlug: quote.citySlug,
    },
  };
}
