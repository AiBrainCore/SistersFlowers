import { NextResponse } from "next/server";
import { addressMatchesCity } from "@/lib/delivery-engine/city";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { priceDelivery } from "@/lib/delivery-engine/pricing";
import { signDeliveryQuote } from "@/lib/delivery-engine/quote";
import { allowDeliveryRequest, clientIp } from "@/lib/delivery-engine/rate-limit";
import {
  getDeliveryEngineSettings,
  recordDeliveryApiUsage,
} from "@/lib/delivery-engine/settings";
import {
  vietmapPlace,
  vietmapReverse,
  vietmapRoute,
  VietmapError,
} from "@/lib/delivery-engine/vietmap";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!deliveryEngineV2Enabled()) {
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  }
  if (!vietmapConfigured()) {
    return NextResponse.json({ error: "map_not_configured" }, { status: 503 });
  }
  if (!allowDeliveryRequest(`quote:${clientIp(request)}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const body = (await request.json().catch(() => null)) as {
    citySlug?: string;
    refId?: string;
    lat?: number;
    lng?: number;
    subtotalVnd?: number;
  } | null;
  const citySlug = body?.citySlug === "dalat" ? "dalat" : "danang";
  const subtotalVnd = Math.round(Number(body?.subtotalVnd) || 0);

  const branch = await prisma.branch.findFirst({
    where: { isPrimary: true, deliveryActive: true, city: { slug: citySlug } },
  });
  if (
    !branch?.coordinatesConfirmedAt ||
    branch.latitude == null ||
    branch.longitude == null
  ) {
    return NextResponse.json({ error: "branch_unconfirmed" }, { status: 409 });
  }

  try {
    const resolved = body?.refId
      ? await vietmapPlace(body.refId)
      : await vietmapReverse(Number(body?.lat), Number(body?.lng));
    await recordDeliveryApiUsage(body?.refId ? "place" : "reverse", true, resolved.ms);
    const place = resolved.place;
    if (!addressMatchesCity(citySlug, place.city, place.display)) {
      return NextResponse.json(
        {
          error: "city_mismatch",
          display: place.display,
          city: place.city,
        },
        { status: 409 },
      );
    }
    const settings = await getDeliveryEngineSettings();
    const routed = await vietmapRoute({
      from: { lat: branch.latitude, lng: branch.longitude },
      to: { lat: place.lat, lng: place.lng },
      vehicle: settings.vehicle,
    });
    await recordDeliveryApiUsage("route", true, routed.ms);
    const priced = priceDelivery({
      distanceMeters: routed.route.distanceMeters,
      subtotalVnd,
      fulfillment: "delivery",
      settings,
    });
    if (!priced.ok || priced.feeVnd == null) {
      return NextResponse.json(
        { error: priced.reason || "unpriced", distanceMeters: priced.distanceMeters },
        { status: 422 },
      );
    }
    const token = signDeliveryQuote({
      citySlug,
      address: place.display,
      lat: place.lat,
      lng: place.lng,
      distanceMeters: priced.distanceMeters,
      feeVnd: priced.feeVnd,
      subtotalVnd,
      pricingVersion: settings.pricingVersion,
      vehicle: settings.vehicle,
      exp: Date.now() + settings.quoteTtlSeconds * 1000,
    });
    return NextResponse.json({
      token,
      display: place.display,
      distanceMeters: priced.distanceMeters,
      feeVnd: priced.feeVnd,
      freeApplied: priced.freeApplied,
      pricingVersion: settings.pricingVersion,
    });
  } catch (error) {
    await recordDeliveryApiUsage("quote", false, 0);
    const status = error instanceof VietmapError ? error.status : 502;
    return NextResponse.json({ error: "map_failed" }, { status });
  }
}
