import { AnimationStudioError } from "../errors";
import { getStudioSettings } from "../settings";
import { mockProvider } from "./mock";
import { disabledPaidProviders } from "./paid";
import type { AnimationProvider } from "./types";

export async function resolveProvider(requested?: string | null): Promise<AnimationProvider> {
  const id = (requested || "mock").trim() || "mock";
  if (id === "mock") return mockProvider;

  const settings = await getStudioSettings();
  if (!settings.paidGenerationEnabled) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  // Even when a future owner enables the flag, billed calls stay blocked in this release.
  if (id in disabledPaidProviders) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  throw new AnimationStudioError("unknown_provider");
}
