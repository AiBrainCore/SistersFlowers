import { prisma } from "@/lib/db";
import { getStudioSettings } from "./settings";
import { MEDIA_CAPABILITIES, modelCanActivate } from "./media-capabilities";
import { FUTURE_VIDEO_PROVIDERS } from "./providers/adapter";
import { AnimationStudioError } from "./errors";

export function falKeyConfigured(): boolean {
  return Boolean(process.env.FAL_KEY?.trim());
}

export async function providerSettingsSnapshot() {
  const settings = await getStudioSettings();
  const recent = await prisma.animMediaRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      modelId: true,
      status: true,
      estimatedCostMicros: true,
      actualCostMicros: true,
      billedCostMicros: true,
    },
  });
  return {
    provider: "fal.ai",
    keyConfigured: falKeyConfigured(),
    paidGenerationEnabled: settings.paidGenerationEnabled,
    paidMediaEnabled: settings.paidMediaEnabled,
    publishingEnabled: settings.publishingEnabled,
    paidAuthorized: process.env.ANIMATION_PAID_MEDIA_AUTHORIZED === "yes",
    episodeLimitMicros: settings.episodeLimitMicros,
    dayLimitMicros: settings.dayLimitMicros,
    monthLimitMicros: settings.monthLimitMicros,
    shotLimitMicros: settings.shotLimitMicros,
    balanceSupported: false,
    futureProviders: FUTURE_VIDEO_PROVIDERS,
    models: MEDIA_CAPABILITIES.filter((model) => model.family !== "mock").map((model) => ({
      id: model.id,
      provider: model.provider,
      endpoint: model.endpoint,
      resolutions: model.resolutions,
      durationsSec: model.durationsSec,
      aspectRatios: model.aspectRatios,
      billingUnit: model.billingUnit,
      pricingVerified: model.pricingVerified,
      pricingCheckedAt: model.pricingCheckedAt,
      pricingNote: model.pricingNote,
      referenceMode: model.referenceMode,
      activatable: modelCanActivate(model),
      sampleEstimateMicros: Number(model.estimateMicros({
        durationSec: model.durationsSec.includes(5) ? 5 : model.durationsSec[0] || 5,
        resolution: model.resolutions.includes("480p") ? "480p" : model.resolutions[0] || "720p",
      })),
    })),
    recent,
  };
}

/**
 * Confirms the fal key can read model pricing. This does not submit a generation.
 * Without a key the check stops before any network call.
 */
export async function checkFalConnection(): Promise<{
  ok: boolean;
  paid: false;
  reason: string;
  checkedAt: string;
}> {
  const checkedAt = new Date().toISOString();
  if (!falKeyConfigured()) {
    return { ok: false, paid: false, reason: "key_missing", checkedAt };
  }
  const url = new URL("https://api.fal.ai/v1/models/pricing");
  url.searchParams.set("endpoint_id", "fal-ai/wan/v2.2-a14b/image-to-video/turbo");
  const response = await fetch(url, {
    headers: { Authorization: `Key ${process.env.FAL_KEY}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) return { ok: false, paid: false, reason: "pricing_unavailable", checkedAt };
  return { ok: true, paid: false, reason: "pricing_readable", checkedAt };
}

export async function disablePaidMedia(staffId: string) {
  await getStudioSettings();
  return prisma.animStudioSetting.update({
    where: { id: "default" },
    data: {
      paidGenerationEnabled: false,
      paidMediaEnabled: false,
      paidVoiceEnabled: false,
      paidLipSyncEnabled: false,
      publishingEnabled: false,
      updatedByStaffId: staffId,
    },
  });
}

export function assertNoSecretLeak(value: string) {
  const key = process.env.FAL_KEY?.trim();
  if (key && value.includes(key)) throw new AnimationStudioError("secret_leak");
}
