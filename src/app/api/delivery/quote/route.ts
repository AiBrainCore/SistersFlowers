import { NextResponse } from "next/server";
import { addressMatchesCity } from "@/lib/delivery-engine/city";
import {
  PLACE_CACHE_MS,
  ROUTE_CACHE_MS,
  remember,
} from "@/lib/delivery-engine/cache";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { priceDelivery } from "@/lib/delivery-engine/pricing";
import { signDeliveryQuote } from "@/lib/delivery-engine/quote";
import { allowDeliveryRequest, clientIp } from "@/lib/delivery-engine/rate-limit";
import {
  deliveryBudgetExceeded,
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

function coordKey(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export async function POST(request: Request) {
  if (!deliveryEngineV2Enabled()) {
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  }
  if (!vietmapConfigured()) {
    return NextResponse.json({ error: "map_not_configured" }, { status: 503 });
  }
  if (!allowDeliveryRequest(`quote:${clientIp(request)}`, 12, 60_000)) {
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
    const settings = await getDeliveryEngineSettings();
    const placeKind = body?.refId ? "place" : "reverse";
    const placeKey = body?.refId
      ? `place:${body.refId}`
      : `reverse:${coordKey(Number(body?.lat), Number(body?.lng))}`;
    const resolved = await remember(placeKey, PLACE_CACHE_MS, async () => {
      if (await deliveryBudgetExceeded(settings.dailyRequestLimit)) {
        throw new VietmapError(429, "budget_exceeded");
      }
      return body?.refId
        ? vietmapPlace(body.refId)
        : vietmapReverse(Number(body?.lat), Number(body?.lng));
    });
    if (resolved.cache === "miss") {
      await recordDeliveryApiUsage(placeKind, true, resolved.value.ms);
    } else {
      await recordDeliveryApiUsage(`${placeKind}_cache`, true, 0);
    }
    const place = resolved.value.place;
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
    const routeKey = `route:${branch.id}:${coordKey(branch.latitude, branch.longitude)}:${coordKey(place.lat, place.lng)}:${settings.vehicle}`;
    const routed = await remember(routeKey, ROUTE_CACHE_MS, async () => {
      if (await deliveryBudgetExceeded(settings.dailyRequestLimit)) {
        throw new VietmapError(429, "budget_exceeded");
      }
      return vietmapRoute({
        from: { lat: branch.latitude!, lng: branch.longitude! },
        to: { lat: place.lat, lng: place.lng },
        vehicle: settings.vehicle,
      });
    });
    if (routed.cache === "miss") {
      await recordDeliveryApiUsage("route", true, routed.value.ms);
    } else {
      await recordDeliveryApiUsage("route_cache", true, 0);
    }
    const priced = priceDelivery({
      distanceMeters: routed.value.route.distanceMeters,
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
    if (error instanceof VietmapError && error.message === "budget_exceeded") {
      return NextResponse.json({ error: "budget_exceeded" }, { status: 429 });
    }
    await recordDeliveryApiUsage("quote", false, 0);
    const status = error instanceof VietmapError ? error.status : 502;
    return NextResponse.json({ error: "map_failed" }, { status });
  }
}
