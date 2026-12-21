import { NextResponse } from "next/server";
import { deliveryEngineV2Enabled } from "@/lib/delivery-engine/flag";
import { priceDelivery } from "@/lib/delivery-engine/pricing";
import { readDeliveryQuote, signDeliveryQuote } from "@/lib/delivery-engine/quote";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";

export const dynamic = "force-dynamic";

/** Recalculate the fee from a saved distance. Does not call VIETMAP. */
export async function POST(request: Request) {
  if (!deliveryEngineV2Enabled()) {
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as {
    token?: string;
    subtotalVnd?: number;
  } | null;
  const quote = readDeliveryQuote(body?.token);
  if (!quote) {
    return NextResponse.json({ error: "quote_expired" }, { status: 409 });
  }
  const settings = await getDeliveryEngineSettings();
  const subtotalVnd = Math.round(Number(body?.subtotalVnd) || 0);
  const priced = priceDelivery({
    distanceMeters: quote.distanceMeters,
    subtotalVnd,
    fulfillment: "delivery",
    settings,
  });
  if (!priced.ok || priced.feeVnd == null) {
    return NextResponse.json({ error: priced.reason || "unpriced" }, { status: 422 });
  }
  const token = signDeliveryQuote({
    ...quote,
    feeVnd: priced.feeVnd,
    subtotalVnd,
    pricingVersion: settings.pricingVersion,
    exp: Date.now() + settings.quoteTtlSeconds * 1000,
  });
  return NextResponse.json({
    token,
    feeVnd: priced.feeVnd,
    distanceMeters: priced.distanceMeters,
    freeApplied: priced.freeApplied,
  });
}
