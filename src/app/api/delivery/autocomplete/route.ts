import { NextResponse } from "next/server";
import {
  AUTOCOMPLETE_CACHE_MS,
  remember,
} from "@/lib/delivery-engine/cache";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { allowDeliveryRequest, clientIp } from "@/lib/delivery-engine/rate-limit";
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

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!deliveryEngineV2Enabled()) {
    return NextResponse.json({ error: "disabled" }, { status: 404 });
  }
  if (!vietmapConfigured()) {
    return NextResponse.json({ error: "map_not_configured" }, { status: 503 });
  }
  if (!allowDeliveryRequest(`ac:${clientIp(request)}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as {
    text?: string;
    citySlug?: string;
  } | null;
  const text = normalizeSearchText(body?.text || "").slice(0, 120);
  if (!shouldSearchAddress(text)) {
    return NextResponse.json({ suggestions: [] });
  }
  const citySlug = body?.citySlug === "dalat" ? "dalat" : "danang";
  const branch = await prisma.branch.findFirst({
    where: { isPrimary: true, city: { slug: citySlug } },
    select: { latitude: true, longitude: true, coordinatesConfirmedAt: true },
  });
  const focus =
    branch?.coordinatesConfirmedAt &&
    branch.latitude != null &&
    branch.longitude != null
      ? { lat: branch.latitude, lng: branch.longitude }
      : null;
  const cacheKey = `ac:${citySlug}:${text.toLocaleLowerCase("vi")}:${focus ? `${focus.lat},${focus.lng}` : "nofocus"}`;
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
    return NextResponse.json({ suggestions: cached.value.suggestions });
  } catch (error) {
    if (error instanceof VietmapError && error.message === "budget_exceeded") {
      return NextResponse.json({ error: "budget_exceeded" }, { status: 429 });
    }
    await recordDeliveryApiUsage("autocomplete", false, 0);
    const status = error instanceof VietmapError ? error.status : 502;
    return NextResponse.json({ error: "map_failed" }, { status });
  }
}
