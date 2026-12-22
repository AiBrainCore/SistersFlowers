import { NextResponse } from "next/server";
import { publicDeliveryCitySlug } from "@/lib/delivery-engine/autocomplete-request";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { quoteDeliveryAddress } from "@/lib/delivery-engine/quote-request";
import { allowDeliveryRequest, clientIp } from "@/lib/delivery-engine/rate-limit";

export const dynamic = "force-dynamic";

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
  const result = await quoteDeliveryAddress({
    citySlug: publicDeliveryCitySlug(body?.citySlug),
    refId: body?.refId,
    lat: body?.lat,
    lng: body?.lng,
    subtotalVnd: Math.round(Number(body?.subtotalVnd) || 0),
  });
  return NextResponse.json(result.body, { status: result.status });
}
