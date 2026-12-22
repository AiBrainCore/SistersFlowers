import { NextResponse } from "next/server";
import {
  publicDeliveryCitySlug,
  searchDeliveryAddresses,
} from "@/lib/delivery-engine/autocomplete-request";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { allowDeliveryRequest, clientIp } from "@/lib/delivery-engine/rate-limit";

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
  const result = await searchDeliveryAddresses({
    text: body?.text || "",
    citySlug: publicDeliveryCitySlug(body?.citySlug),
  });
  return NextResponse.json(result.body, { status: result.status });
}
