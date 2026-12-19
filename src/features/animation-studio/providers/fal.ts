import { AnimationStudioError } from "../errors";
import { mediaCapability } from "../media-capabilities";
import { downloadProviderAsset } from "../download";
import { getStudioSettings } from "../settings";
import { assertFalResultUrl, falQueueUrls } from "./fal-result";
import { readFalCredential } from "../provider-secrets";

export type FalMediaInput = {
  modelId: string;
  prompt: string;
  imageUrl?: string;
  endImageUrl?: string;
  referenceImageUrls?: string[];
  durationSec: number;
  aspectRatio: string;
  resolution: string;
  idempotencyKey?: string;
};

function h3Resolution(resolution: string) {
  if (resolution === "480p") return "480P";
  if (resolution === "1080p") return "1080P";
  return "768P";
}

export function buildFalInput(input: FalMediaInput): { endpoint: string; body: Record<string, unknown> } {
  const capability = mediaCapability(input.modelId);
  if (!capability || capability.family === "mock") throw new AnimationStudioError("unknown_model");
  const body: Record<string, unknown> = { prompt: input.prompt };
  if (capability.payloadShape === "wan22") {
    body.image_url = input.imageUrl || "";
    if (input.endImageUrl) body.end_image_url = input.endImageUrl;
    body.aspect_ratio = input.aspectRatio;
    body.resolution = input.resolution;
  } else if (capability.payloadShape === "wan3") {
    body.start_image_url = input.imageUrl || "";
    if (input.endImageUrl) body.end_image_url = input.endImageUrl;
    if (capability.referenceMode === "reference_images") {
      body.reference_image_urls = input.referenceImageUrls || (input.imageUrl ? [input.imageUrl] : []);
    }
    body.duration = input.durationSec;
    body.aspect_ratio = input.aspectRatio;
    body.resolution = input.resolution;
  } else if (capability.payloadShape === "h3") {
    body.image_url = input.imageUrl || "";
    if (input.endImageUrl) body.end_image_url = input.endImageUrl;
    body.duration = input.durationSec;
    body.resolution = h3Resolution(input.resolution);
    body.prompt_expansion_mode = "disabled";
  } else if (capability.payloadShape === "h3ref") {
    body.reference_image_urls = input.referenceImageUrls || (input.imageUrl ? [input.imageUrl] : []);
    body.duration = input.durationSec;
    body.resolution = h3Resolution(input.resolution);
    body.aspect_ratio = input.aspectRatio;
    body.prompt_expansion_mode = "disabled";
  } else if (capability.payloadShape === "hailuo") {
    body.image_url = input.imageUrl || "";
    if (capability.id.includes("standard")) body.duration = String(input.durationSec);
  } else {
    body.image_url = input.imageUrl || "";
    body.duration = String(input.durationSec);
    if (input.endImageUrl) body.tail_image_url = input.endImageUrl;
  }
  return { endpoint: capability.endpoint, body };
}

export async function paidMediaCallsAllowed(): Promise<boolean> {
  const settings = await getStudioSettings();
  return (
    settings.paidGenerationEnabled &&
    settings.paidMediaEnabled &&
    process.env.ANIMATION_PAID_MEDIA_AUTHORIZED === "yes" &&
    Boolean(await readFalCredential().catch(() => ""))
  );
}

/** fal.ai queue adapter. Paid calls stay blocked unless a later owner authorization is present. */
export async function submitFalMedia(input: FalMediaInput): Promise<{ requestId: string }> {
  if (!(await paidMediaCallsAllowed())) throw new AnimationStudioError("paid_provider_disabled");
  const built = buildFalInput(input);
  if (!input.imageUrl?.startsWith("https://") || input.imageUrl.startsWith("private-asset:")) {
    throw new AnimationStudioError("reference_url_unavailable");
  }
  const response = await fetch(`https://queue.fal.run/${built.endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${await readFalCredential()}`,
      "Content-Type": "application/json",
      ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
    },
    body: JSON.stringify(built.body),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new AnimationStudioError("provider_submit_failed");
  const payload = (await response.json()) as { request_id?: string };
  if (!payload.request_id) throw new AnimationStudioError("provider_submit_failed");
  return { requestId: payload.request_id };
}

export async function readFalMediaStatus(modelId: string, requestId: string): Promise<{ status: string }> {
  if (!(await paidMediaCallsAllowed())) throw new AnimationStudioError("paid_provider_disabled");
  const capability = mediaCapability(modelId);
  if (!capability) throw new AnimationStudioError("unknown_model");
  const response = await fetch(
    falQueueUrls(capability.endpoint, requestId).statusUrl,
    {
      headers: { Authorization: `Key ${await readFalCredential()}` },
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok) throw new AnimationStudioError("provider_status_failed");
  const payload = (await response.json()) as { status?: string };
  return { status: payload.status || "unknown" };
}

export async function cancelFalMedia(modelId: string, requestId: string): Promise<void> {
  if (!(await paidMediaCallsAllowed())) throw new AnimationStudioError("paid_provider_disabled");
  const capability = mediaCapability(modelId);
  if (!capability) throw new AnimationStudioError("unknown_model");
  await fetch(
    falQueueUrls(capability.endpoint, requestId).cancelUrl,
    {
      method: "PUT",
      headers: { Authorization: `Key ${await readFalCredential()}` },
      signal: AbortSignal.timeout(15000),
    },
  );
}

export async function downloadFalResult(url: string) {
  if (!(await paidMediaCallsAllowed())) throw new AnimationStudioError("paid_provider_disabled");
  return downloadProviderAsset(assertFalResultUrl(url));
}
