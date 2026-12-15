import { createHash } from "crypto";
import { storeUploadedAsset } from "./catalog";
import { downloadProviderAsset } from "./download";
import { AnimationStudioError } from "./errors";
import { assertFalResultUrl } from "./providers/fal-result";
import { requireAnimationStudioEnabled } from "./settings";

/** Finished media import from allowlisted fal CDN — never creates a new paid generation. */
export const URL_IMPORT_MAX_BYTES = 80 * 1024 * 1024;
/** Normalized soundtrack WAV for IVORY exceeds 80 MiB (~92 MiB). Separate secure path. */
export const URL_IMPORT_LARGE_AUDIO_MAX_BYTES = 120 * 1024 * 1024;
export const URL_IMPORT_TIMEOUT_MS = 120_000;
export const URL_IMPORT_LARGE_AUDIO_TIMEOUT_MS = 300_000;

export async function downloadFalCdnForImport(
  rawUrl: string,
  options?: { largeAudio?: boolean },
) {
  assertFalResultUrl(rawUrl);
  const maxBytes = options?.largeAudio ? URL_IMPORT_LARGE_AUDIO_MAX_BYTES : URL_IMPORT_MAX_BYTES;
  const timeoutMs = options?.largeAudio ? URL_IMPORT_LARGE_AUDIO_TIMEOUT_MS : URL_IMPORT_TIMEOUT_MS;
  return downloadProviderAsset(rawUrl, undefined, undefined, maxBytes, timeoutMs);
}

export async function importFalCdnAsset(input: {
  seriesId: string;
  episodeId?: string;
  characterId?: string;
  kind: string;
  url: string;
  /** Stable storage key for idempotent retries. */
  storageKey: string;
  expectedSha256?: string;
  /** Use for WAV/MP3 that may exceed the default 80 MiB package limit. */
  largeAudio?: boolean;
}) {
  await requireAnimationStudioEnabled();
  const downloaded = await downloadFalCdnForImport(input.url, { largeAudio: input.largeAudio });
  const sha256 = createHash("sha256").update(downloaded.bytes).digest("hex");
  if (input.expectedSha256 && input.expectedSha256 !== sha256) {
    throw new AnimationStudioError("checksum_mismatch");
  }
  let mimeType = downloaded.mimeType;
  if (mimeType === "application/octet-stream") {
    if (input.storageKey.endsWith(".wav")) mimeType = "audio/wav";
    else if (input.storageKey.endsWith(".mp3")) mimeType = "audio/mpeg";
    else if (input.storageKey.endsWith(".mp4")) mimeType = "video/mp4";
    else if (input.storageKey.endsWith(".jpg") || input.storageKey.endsWith(".jpeg")) mimeType = "image/jpeg";
    else if (input.storageKey.endsWith(".png")) mimeType = "image/png";
  }
  const source = input.largeAudio ? "url_import_large_audio" : "url_import";
  const asset = await storeUploadedAsset({
    seriesId: input.seriesId,
    episodeId: input.episodeId,
    characterId: input.characterId,
    kind: input.kind,
    mimeType,
    bytes: downloaded.bytes,
    source,
    storageKey: input.storageKey,
  });
  return { asset, sha256, byteSize: downloaded.bytes.byteLength, mimeType };
}
