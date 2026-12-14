import { createHash } from "crypto";
import { AnimationStudioError } from "./errors";
import { voiceChunkFitsCue } from "./timeline-cues";

export const READ_ALOUD_LANGUAGES = ["vi", "en", "ru", "ko", "zh", "auto"] as const;
export type ReadAloudLanguage = (typeof READ_ALOUD_LANGUAGES)[number];

const VOICE_RE = /^[a-z0-9-]{1,64}$/;
const INLINE_TAGS = [
  "pause",
  "long-pause",
  "laugh",
  "chuckle",
  "giggle",
  "cry",
  "sigh",
  "breath",
  "inhale",
  "exhale",
  "tsk",
  "tongue-click",
  "lip-smack",
  "hum-tune",
];
const WRAP_TAGS = ["whisper", "soft", "slow"];

export type ReadAloudInput = {
  text: string;
  voiceId?: string;
  language?: string;
  cueDurationMs?: number;
};

export type ReadAloudResult = {
  bytes: Buffer;
  contentType: string;
  durationMs: number | null;
  fitsCue: boolean | null;
  cacheKey: string;
};

const cache = new Map<string, { bytes: Buffer; contentType: string; durationMs: number | null }>();

/** Speak prose. Incoming delivery tags cannot steer the preview. */
export function prepareReadAloudText(raw: string): string {
  let text = raw.replace(/\r\n/g, "\n");
  const inline = new RegExp(`\\[(?:${INLINE_TAGS.join("|")})\\]`, "gi");
  text = text.replace(inline, " ");
  for (const tag of WRAP_TAGS) {
    const wrap = new RegExp(`</?${tag}>`, "gi");
    text = text.replace(wrap, "");
  }
  text = text.replace(/```[\s\S]*?```/g, " [pause] Code block omitted. ");
  text = text.replace(/`([^`]+)`/g, "$1");
  text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  text = text.replace(/^#{1,6}\s+/gm, "");
  text = text.replace(/\*\*([^*]+)\*\*/g, "$1");
  text = text.replace(/__([^_]+)__/g, "$1");
  text = text.replace(/^\s*\|(.+)\|\s*$/gm, (_match, row: string) =>
    row
      .split("|")
      .map((cell) => cell.trim())
      .filter(Boolean)
      .join(". "),
  );
  text = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
  return text;
}

export function normalizeReadAloudInput(input: ReadAloudInput): {
  text: string;
  voiceId: string;
  language: ReadAloudLanguage;
  cueDurationMs: number | null;
} {
  const text = prepareReadAloudText(input.text || "");
  if (!text || text.length > 15_000) throw new AnimationStudioError("invalid_read_aloud");
  const voiceId = (input.voiceId || "eve").trim().toLowerCase();
  if (!VOICE_RE.test(voiceId)) throw new AnimationStudioError("invalid_voice");
  const language = (input.language || "vi").trim() as ReadAloudLanguage;
  if (!READ_ALOUD_LANGUAGES.includes(language)) throw new AnimationStudioError("invalid_language");
  let cueDurationMs: number | null = null;
  if (input.cueDurationMs != null && input.cueDurationMs !== 0) {
    if (!Number.isInteger(input.cueDurationMs) || input.cueDurationMs < 200 || input.cueDurationMs > 45_000) {
      throw new AnimationStudioError("invalid_duration");
    }
    cueDurationMs = input.cueDurationMs;
  }
  return { text, voiceId, language, cueDurationMs };
}

export function readAloudCacheKey(text: string, voiceId: string, language: string, speed = 1): string {
  return createHash("sha256").update(`${text}\n${voiceId}\n${language}\n${speed}`).digest("hex");
}

export function cueFit(durationMs: number | null, cueDurationMs: number | null): boolean | null {
  if (durationMs == null || cueDurationMs == null) return null;
  return voiceChunkFitsCue(durationMs, cueDurationMs);
}

/**
 * Batch Grok TTS for a staff dialogue preview.
 * The call stays off unless paid generation is already enabled and a server key exists.
 * Preview audio is not stored as an approved voice asset.
 */
export async function synthesizeReadAloud(
  input: ReadAloudInput,
  options: {
    paidGenerationEnabled: boolean;
    apiKey?: string;
    fetchImpl?: typeof fetch;
    probeDurationMs?: (bytes: Buffer, mimeType: string) => Promise<number>;
  },
): Promise<ReadAloudResult> {
  if (!options.paidGenerationEnabled) throw new AnimationStudioError("paid_generation_disabled");
  const apiKey = options.apiKey ?? process.env.XAI_API_KEY ?? "";
  if (!apiKey) throw new AnimationStudioError("voice_key_missing");
  const normalized = normalizeReadAloudInput(input);
  const cacheKey = readAloudCacheKey(normalized.text, normalized.voiceId, normalized.language);
  const cached = cache.get(cacheKey);
  let bytes: Buffer;
  let contentType: string;
  let durationMs: number | null;
  if (cached) {
    bytes = cached.bytes;
    contentType = cached.contentType;
    durationMs = cached.durationMs;
  } else {
    const fetchImpl = options.fetchImpl ?? fetch;
    const response = await fetchImpl("https://api.x.ai/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: normalized.text,
        voice_id: normalized.voiceId,
        language: normalized.language,
      }),
    });
    if (response.status === 404) throw new AnimationStudioError("unknown_voice");
    if (!response.ok) throw new AnimationStudioError("voice_preview_failed");
    bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength < 32 || bytes.byteLength > 8 * 1024 * 1024) {
      throw new AnimationStudioError("voice_preview_failed");
    }
    contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "audio/mpeg";
    durationMs = null;
    if (options.probeDurationMs) {
      durationMs = await options.probeDurationMs(bytes, contentType).catch(() => null);
    }
    cache.set(cacheKey, { bytes, contentType, durationMs });
    if (cache.size > 40) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
  }
  return {
    bytes,
    contentType,
    durationMs,
    fitsCue: cueFit(durationMs, normalized.cueDurationMs),
    cacheKey,
  };
}

export function clearReadAloudCache() {
  cache.clear();
}
