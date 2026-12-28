/** Default OpenAI model for catalog analysis, translation, and review lookups. */
export const DEFAULT_OPENAI_MODEL = "gpt-6-luna";

function isLegacyModel(model: string) {
  return /^gpt-[34]/.test(model);
}

/** Chat Completions settings for short JSON tasks. */
export function chatJsonParams(model: string, maxTokens: number, temperature = 0.2) {
  if (isLegacyModel(model)) {
    return { temperature, max_completion_tokens: maxTokens };
  }
  if (/^gpt-6(-luna|-sol|\.1-terra)/.test(model)) {
    return {
      reasoning_effort: "none",
      temperature,
      max_completion_tokens: maxTokens,
      // One-off product prompts are not reused, so skip paid cache writes.
      prompt_cache_options: { mode: "explicit" },
    };
  }
  return { reasoning_effort: "low", max_completion_tokens: maxTokens + 4000 };
}

/** Responses API settings for web search lookups. */
export function searchReasoningParams(model: string) {
  if (isLegacyModel(model)) return { temperature: 0.1 };
  return { reasoning: { effort: "low" } };
}
