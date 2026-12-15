import { createHash } from "crypto";
import { storeUploadedAsset } from "./catalog";
import { downloadProviderAsset } from "./download";
import { AnimationStudioError } from "./errors";
import { assertFalResultUrl } from "./providers/fal-result";
import { requireAnimationStudioEnabled } from "./settings";

/** Finished media import from allowlisted fal CDN — never creates a new paid generation. */
export const URL_IMPORT_MAX_BYTES = 80 * 1024 * 1024;
export const URL_IMPORT_TIMEOUT_MS = 120_000;

export async function downloadFalCdnForImport(rawUrl: string) {
  assertFalResultUrl(rawUrl);
  return downloadProviderAsset(
    rawUrl,
    undefined,
    undefined,
    URL_IMPORT_MAX_BYTES,
    URL_IMPORT_TIMEOUT_MS,
  );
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
}) {
  await requireAnimationStudioEnabled();
  const downloaded = await downloadFalCdnForImport(input.url);
  const sha256 = createHash("sha256").update(downloaded.bytes).digest("hex");
  if (input.expectedSha256 && input.expectedSha256 !== sha256) {
    throw new AnimationStudioError("checksum_mismatch");
  }
  const asset = await storeUploadedAsset({
    seriesId: input.seriesId,
    episodeId: input.episodeId,
    characterId: input.characterId,
    kind: input.kind,
    mimeType: downloaded.mimeType,
    bytes: downloaded.bytes,
    source: "url_import",
    storageKey: input.storageKey,
  });
  return { asset, sha256, byteSize: downloaded.bytes.byteLength, mimeType: downloaded.mimeType };
}
