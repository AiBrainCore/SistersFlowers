import { NextResponse } from "next/server";
import { deliveryEngineV2Enabled, vietmapConfigured } from "@/lib/delivery-engine/flag";
import { allowDeliveryRequest, clientIp } from "@/lib/delivery-engine/rate-limit";
import { recordDeliveryApiUsage } from "@/lib/delivery-engine/settings";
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
  if (!allowDeliveryRequest(`ac:${clientIp(request)}`, 30, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as {
    text?: string;
    citySlug?: string;
  } | null;
  const text = body?.text?.trim() || "";
  if (text.length < 3) {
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
  try {
    const result = await vietmapAutocomplete({ text: text.slice(0, 120), focus });
    await recordDeliveryApiUsage("autocomplete", true, result.ms);
    return NextResponse.json({ suggestions: result.suggestions });
  } catch (error) {
    await recordDeliveryApiUsage("autocomplete", false, 0);
    const status = error instanceof VietmapError ? error.status : 502;
    return NextResponse.json({ error: "map_failed" }, { status });
  }
}
