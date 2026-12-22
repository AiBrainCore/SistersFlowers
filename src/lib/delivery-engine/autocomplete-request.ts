import {
  AUTOCOMPLETE_CACHE_MS,
  remember,
} from "@/lib/delivery-engine/cache";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import {
  normalizeSearchText,
  shouldSearchAddress,
} from "@/lib/delivery-engine/search-text";
import {
  deliveryBudgetExceeded,
  getDeliveryEngineSettings,
  recordDeliveryApiUsage,
} from "@/lib/delivery-engine/settings";
import { vietmapAutocomplete, VietmapError } from "@/lib/delivery-engine/vietmap";
import { prisma } from "@/lib/db";

export type DeliveryCitySlug = "dalat" | "danang";

export function publicDeliveryCitySlug(value: unknown): DeliveryCitySlug {
  return value === "dalat" ? "dalat" : "danang";
}

export function exactDeliveryCitySlug(value: unknown): DeliveryCitySlug | null {
  return value === "dalat" || value === "danang" ? value : null;
}

export async function searchDeliveryAddresses(input: {
  text: string;
  citySlug: DeliveryCitySlug;
}): Promise<
  | { ok: true; status: 200; body: { suggestions: { refId: string; display: string }[] } }
  | { ok: false; status: number; body: { error: string } }
> {
  if (!deliveryEngineV2Enabled()) {
    return { ok: false, status: 404, body: { error: "disabled" } };
  }
  if (!vietmapConfigured()) {
    return { ok: false, status: 503, body: { error: "map_not_configured" } };
  }
  const text = normalizeSearchText(input.text).slice(0, 120);
  if (!shouldSearchAddress(text)) {
    return { ok: true, status: 200, body: { suggestions: [] } };
  }
  const branch = await prisma.branch.findFirst({
    where: { isPrimary: true, city: { slug: input.citySlug } },
    select: { latitude: true, longitude: true, coordinatesConfirmedAt: true },
  });
  const focus =
    branch?.coordinatesConfirmedAt &&
    branch.latitude != null &&
    branch.longitude != null
      ? { lat: branch.latitude, lng: branch.longitude }
      : null;
  const cacheKey = `ac:${input.citySlug}:${text.toLocaleLowerCase("vi")}:${focus ? `${focus.lat},${focus.lng}` : "nofocus"}`;
  try {
    const cached = await remember(cacheKey, AUTOCOMPLETE_CACHE_MS, async () => {
      const settings = await getDeliveryEngineSettings();
      if (await deliveryBudgetExceeded(settings.dailyRequestLimit)) {
        throw new VietmapError(429, "budget_exceeded");
      }
      return vietmapAutocomplete({ text, focus });
    });
    if (cached.cache === "miss") {
      await recordDeliveryApiUsage("autocomplete", true, cached.value.ms);
    } else {
      await recordDeliveryApiUsage("autocomplete_cache", true, 0);
    }
    return {
      ok: true,
      status: 200,
      body: { suggestions: cached.value.suggestions },
    };
  } catch (error) {
    if (error instanceof VietmapError && error.message === "budget_exceeded") {
      return { ok: false, status: 429, body: { error: "budget_exceeded" } };
    }
    await recordDeliveryApiUsage("autocomplete", false, 0);
    const status = error instanceof VietmapError ? error.status : 502;
    return { ok: false, status, body: { error: "map_failed" } };
  }
}
