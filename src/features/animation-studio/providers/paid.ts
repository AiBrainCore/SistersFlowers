import { AnimationStudioError } from "../errors";
import type { AnimationProvider } from "./types";

/**
 * Paid adapters stay inert. This stage never activates a billed API,
 * even if a key is present in the environment.
 */
export function createDisabledPaidProvider(id: string): AnimationProvider {
  return {
    id,
    paid: true,
    estimateMicros() {
      return BigInt(0);
    },
    async submit() {
      throw new AnimationStudioError("paid_provider_disabled");
    },
    async lookup() {
      throw new AnimationStudioError("paid_provider_disabled");
    },
  };
}

export const disabledPaidProviders = {
  openai_video: createDisabledPaidProvider("openai_video"),
  external_tts: createDisabledPaidProvider("external_tts"),
};
