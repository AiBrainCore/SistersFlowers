import { prisma } from "@/lib/db";
import { getStudioSettings } from "./settings";
import { MEDIA_CAPABILITIES, modelCanActivate } from "./media-capabilities";
import { FUTURE_VIDEO_PROVIDERS } from "./providers/adapter";
import { AnimationStudioError } from "./errors";
import { falSecretStatus, readFalCredential } from "./provider-secrets";

export async function falKeyConfigured(): Promise<boolean> {
  return Boolean(await readFalCredential().catch(() => ""));
}

async function baseProviderSnapshot() {
  const [settings, secret, keyConfigured] = await Promise.all([
    getStudioSettings(),
    falSecretStatus(),
    falKeyConfigured(),
  ]);
  return {
    provider: "fal.ai" as const,
    keyConfigured,
    keySource: secret.source,
    encryptionReady: secret.encryptionReady,
    keyUpdatedAt: secret.updatedAt,
    paidGenerationEnabled: settings.paidGenerationEnabled,
    paidMediaEnabled: settings.paidMediaEnabled,
    publishingEnabled: settings.publishingEnabled,
    paidAuthorized: process.env.ANIMATION_PAID_MEDIA_AUTHORIZED === "yes",
    episodeLimitMicros: settings.episodeLimitMicros,
    dayLimitMicros: settings.dayLimitMicros,
    monthLimitMicros: settings.monthLimitMicros,
    shotLimitMicros: settings.shotLimitMicros,
  };
}

/** Lightweight snapshot for the owner key form. Avoids model and recent-cost work. */
export async function providerKeySettingsSnapshot() {
  return baseProviderSnapshot();
}

export async function providerSettingsSnapshot() {
  const base = await baseProviderSnapshot();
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
    ...base,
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
  let credential = "";
  try {
    credential = await readFalCredential();
  } catch {
    return { ok: false, paid: false, reason: "secret_unreadable", checkedAt };
  }
  if (!credential) {
    return { ok: false, paid: false, reason: "key_missing", checkedAt };
  }
  const url = new URL("https://api.fal.ai/v1/models/pricing");
  url.searchParams.set("endpoint_id", "fal-ai/wan/v2.2-a14b/image-to-video/turbo");
  try {
    const response = await fetch(url, {
      headers: { Authorization: `Key ${credential}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return { ok: false, paid: false, reason: "pricing_unavailable", checkedAt };
    return { ok: true, paid: false, reason: "pricing_readable", checkedAt };
  } catch {
    return { ok: false, paid: false, reason: "pricing_unavailable", checkedAt };
  }
}

export type FalAccountUsage = {
  paid: false;
  balance: string;
  currency: string;
  balanceReason: string;
  usageReason: string;
  usageTotal: string;
};

/** Reads balance and usage only when the key permissions allow it. Does not generate media. */
export async function readFalAccountUsage(): Promise<FalAccountUsage> {
  const empty: FalAccountUsage = {
    paid: false,
    balance: "",
    currency: "",
    balanceReason: "key_missing",
    usageReason: "key_missing",
    usageTotal: "",
  };
  let credential = "";
  try {
    credential = await readFalCredential();
  } catch {
    return { ...empty, balanceReason: "secret_unreadable", usageReason: "secret_unreadable" };
  }
  if (!credential) return empty;

  let balance = "";
  let currency = "";
  let balanceReason = "unavailable";
  let usageReason = "unavailable";
  let usageTotal = "";
  try {
    const billing = await fetch("https://api.fal.ai/v1/account/billing?expand=credits", {
      headers: { Authorization: `Key ${credential}` },
      signal: AbortSignal.timeout(15000),
    });
    balanceReason = "permission_denied";
    if (billing.ok) {
      const payload = await billing.json() as { credits?: { current_balance?: number; currency?: string } };
      if (typeof payload.credits?.current_balance === "number") {
        balance = payload.credits.current_balance.toFixed(2);
        currency = payload.credits.currency || "USD";
        balanceReason = "available";
      } else {
        balanceReason = "unavailable";
      }
    } else if (billing.status !== 401 && billing.status !== 403) {
      balanceReason = "unavailable";
    }

    const usageUrl = new URL("https://api.fal.ai/v1/models/usage");
    usageUrl.searchParams.set("limit", "50");
    usageUrl.searchParams.set("timeframe", "day");
    const usage = await fetch(usageUrl, {
      headers: { Authorization: `Key ${credential}` },
      signal: AbortSignal.timeout(15000),
    });
    usageReason = "permission_denied";
    if (usage.ok) {
      const payload = await usage.json() as {
        data?: Array<{ cost_total?: number }>;
        results?: Array<{ cost_total?: number }>;
        summary?: Array<{ cost?: number; cost_total?: number }>;
      };
      const rows = Array.isArray(payload.data)
        ? payload.data
        : Array.isArray(payload.results)
          ? payload.results
          : Array.isArray(payload.summary)
            ? payload.summary
            : [];
      const total = rows.reduce((sum, row) => {
        if (typeof row.cost_total === "number") return sum + row.cost_total;
        if ("cost" in row && typeof row.cost === "number") return sum + row.cost;
        return sum;
      }, 0);
      usageTotal = total.toFixed(4);
      usageReason = "available";
    } else if (usage.status !== 401 && usage.status !== 403) {
      usageReason = "unavailable";
    }
  } catch {
    balanceReason = balanceReason === "available" ? balanceReason : "unavailable";
    usageReason = usageReason === "available" ? usageReason : "unavailable";
  }

  return { paid: false, balance, currency, balanceReason, usageReason, usageTotal };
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

/**
 * Owner enables paid media generation only after ANIMATION_PAID_MEDIA_AUTHORIZED=yes.
 * Publishing, voice, and lip-sync stay off.
 */
export async function enablePaidMediaForPilot(staffId: string) {
  if (process.env.ANIMATION_PAID_MEDIA_AUTHORIZED !== "yes") {
    throw new AnimationStudioError("paid_auth_missing");
  }
  await getStudioSettings();
  return prisma.animStudioSetting.update({
    where: { id: "default" },
    data: {
      paidGenerationEnabled: true,
      paidMediaEnabled: true,
      paidVoiceEnabled: false,
      paidLipSyncEnabled: false,
      publishingEnabled: false,
      updatedByStaffId: staffId,
    },
  });
}

export async function assertNoSecretLeak(value: string) {
  const key = await readFalCredential().catch(() => "");
  if (key && value.includes(key)) throw new AnimationStudioError("secret_leak");
}
