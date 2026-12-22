import { addressMatchesCity } from "@/lib/delivery-engine/city";
import {
  PLACE_CACHE_MS,
  ROUTE_CACHE_MS,
  remember,
} from "@/lib/delivery-engine/cache";
import type { DeliveryCitySlug } from "@/lib/delivery-engine/autocomplete-request";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { priceDelivery } from "@/lib/delivery-engine/pricing";
import { signDeliveryQuote } from "@/lib/delivery-engine/quote";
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

function coordKey(lat: number, lng: number) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

export async function quoteDeliveryAddress(input: {
  citySlug: DeliveryCitySlug;
  refId?: string;
  lat?: number;
  lng?: number;
  subtotalVnd: number;
}): Promise<
  | {
      ok: true;
      status: 200;
      body: {
        token: string;
        display: string;
        distanceMeters: number;
        feeVnd: number;
        freeApplied: boolean;
        pricingVersion: number;
      };
    }
  | {
      ok: false;
      status: number;
      body: {
        error: string;
        display?: string;
        city?: string;
        distanceMeters?: number;
      };
    }
> {
  if (!deliveryEngineV2Enabled()) {
    return { ok: false, status: 404, body: { error: "disabled" } };
  }
  if (!vietmapConfigured()) {
    return { ok: false, status: 503, body: { error: "map_not_configured" } };
  }

  const branch = await prisma.branch.findFirst({
    where: {
      isPrimary: true,
      deliveryActive: true,
      city: { slug: input.citySlug },
    },
  });
  if (
    !branch?.coordinatesConfirmedAt ||
    branch.latitude == null ||
    branch.longitude == null
  ) {
    return { ok: false, status: 409, body: { error: "branch_unconfirmed" } };
  }

  try {
    const settings = await getDeliveryEngineSettings();
    const placeKind = input.refId ? "place" : "reverse";
    const placeKey = input.refId
      ? `place:${input.refId}`
      : `reverse:${coordKey(Number(input.lat), Number(input.lng))}`;
    const resolved = await remember(placeKey, PLACE_CACHE_MS, async () => {
      if (await deliveryBudgetExceeded(settings.dailyRequestLimit)) {
        throw new VietmapError(429, "budget_exceeded");
      }
      return input.refId
        ? vietmapPlace(input.refId)
        : vietmapReverse(Number(input.lat), Number(input.lng));
    });
    if (resolved.cache === "miss") {
      await recordDeliveryApiUsage(placeKind, true, resolved.value.ms);
    } else {
      await recordDeliveryApiUsage(`${placeKind}_cache`, true, 0);
    }
    const place = resolved.value.place;
    if (!addressMatchesCity(input.citySlug, place.city, place.display)) {
      return {
        ok: false,
        status: 409,
        body: {
          error: "city_mismatch",
          display: place.display,
          city: place.city,
        },
      };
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
      subtotalVnd: input.subtotalVnd,
      fulfillment: "delivery",
      settings,
    });
    if (!priced.ok || priced.feeVnd == null) {
      return {
        ok: false,
        status: 422,
        body: {
          error: priced.reason || "unpriced",
          distanceMeters: priced.distanceMeters,
        },
      };
    }
    const token = signDeliveryQuote({
      citySlug: input.citySlug,
      address: place.display,
      lat: place.lat,
      lng: place.lng,
      distanceMeters: priced.distanceMeters,
      feeVnd: priced.feeVnd,
      subtotalVnd: input.subtotalVnd,
      pricingVersion: settings.pricingVersion,
      vehicle: settings.vehicle,
      exp: Date.now() + settings.quoteTtlSeconds * 1000,
    });
    return {
      ok: true,
      status: 200,
      body: {
        token,
        display: place.display,
        distanceMeters: priced.distanceMeters,
        feeVnd: priced.feeVnd,
        freeApplied: priced.freeApplied,
        pricingVersion: settings.pricingVersion,
      },
    };
  } catch (error) {
    if (error instanceof VietmapError && error.message === "budget_exceeded") {
      return { ok: false, status: 429, body: { error: "budget_exceeded" } };
    }
    await recordDeliveryApiUsage("quote", false, 0);
    const status = error instanceof VietmapError ? error.status : 502;
    return { ok: false, status, body: { error: "map_failed" } };
  }
}
