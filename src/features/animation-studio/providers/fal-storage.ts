import { AnimationStudioError } from "../errors";
import { readFalCredential } from "../provider-secrets";
import { paidMediaCallsAllowed } from "./fal";

const INITIATE_URLS = [
  "https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3",
  "https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3",
];

type FetchLike = typeof fetch;

/** HTTP-only helper (testable without DB / paid gates). */
export async function putPrivateBytesToFalCdn(input: {
  bytes: Buffer;
  mimeType: string;
  fileName: string;
  apiKey: string;
  fetchImpl?: FetchLike;
}): Promise<{ url: string }> {
  if (!input.apiKey.trim()) throw new AnimationStudioError("provider_auth_failed");
  if (!input.bytes.byteLength) throw new AnimationStudioError("reference_url_unavailable");
  if (!input.mimeType.startsWith("image/")) throw new AnimationStudioError("unsupported_media");
  const fetchImpl = input.fetchImpl || fetch;

  let initiate: { upload_url?: string; file_url?: string } | null = null;
  let lastStatus = 0;
  for (const url of INITIATE_URLS) {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        Authorization: `Key ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        file_name: input.fileName.slice(0, 120) || "reference.png",
        content_type: input.mimeType,
      }),
      signal: AbortSignal.timeout(20000),
    });
    lastStatus = response.status;
    if (!response.ok) continue;
    initiate = (await response.json()) as { upload_url?: string; file_url?: string };
    if (initiate.upload_url && initiate.file_url) break;
    initiate = null;
  }
  if (!initiate?.upload_url || !initiate.file_url) {
    throw new AnimationStudioError(
      lastStatus === 401 || lastStatus === 403 ? "provider_auth_failed" : "reference_url_unavailable",
    );
  }

  const put = await fetchImpl(initiate.upload_url, {
    method: "PUT",
    headers: { "Content-Type": input.mimeType },
    body: new Uint8Array(input.bytes),
    signal: AbortSignal.timeout(60000),
  });
  if (!put.ok) throw new AnimationStudioError("reference_url_unavailable");
  if (!initiate.file_url.startsWith("https://")) throw new AnimationStudioError("reference_url_unavailable");
  return { url: initiate.file_url };
}

/**
 * Push private reference bytes to fal CDN so queue workers get a normal https URL.
 * Does not publish Sisters Flowers private storage — only an ephemeral fal CDN object.
 */
export async function uploadPrivateBytesToFal(input: {
  bytes: Buffer;
  mimeType: string;
  fileName: string;
}): Promise<{ url: string }> {
  if (!(await paidMediaCallsAllowed())) throw new AnimationStudioError("paid_provider_disabled");
  return putPrivateBytesToFalCdn({
    ...input,
    apiKey: await readFalCredential(),
  });
}
