import { NextResponse } from "next/server";
import { vietmapConfigured } from "@/lib/delivery-engine/flag";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getDeliveryEngineSettings();
  return NextResponse.json({
    enabled: true,
    mapConfigured: vietmapConfigured(),
    baseFeeVnd: settings.baseFeeVnd,
    baseDistanceMeters: settings.baseDistanceMeters,
    additionalKmFeeVnd: settings.additionalKmFeeVnd,
    freeDeliveryEnabled: settings.freeDeliveryEnabled,
    freeDeliveryThresholdVnd: settings.freeDeliveryThresholdVnd,
    freeDeliveryDistanceMeters: settings.freeDeliveryDistanceMeters,
    freeDeliveryMode: settings.freeDeliveryMode,
  });
}
