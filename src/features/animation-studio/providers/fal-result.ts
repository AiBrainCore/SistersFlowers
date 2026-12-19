import { AnimationStudioError } from "../errors";
import { mediaCapability } from "../media-capabilities";
import { paidMediaCallsAllowed } from "./fal";

export type FalFetch = (input: string, init?: RequestInit) => Promise<Response>;

let falFetch: FalFetch = (input, init) => fetch(input, init);

/** Test-only fetch replacement. Live paid calls stay gated by paidMediaCallsAllowed. */
export function setFalFetchForTests(next: FalFetch | null) {
  if (process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT !== "yes") {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  falFetch = next || ((input, init) => fetch(input, init));
}

/**
 * fal queue status/result URLs use the full model endpoint path
 * (e.g. fal-ai/wan/v2.2-a14b/image-to-video/turbo), not owner/app only.
 * Truncating to two segments made Wan 2.2 Turbo status checks 404 → provider_status_failed.
 */
export function falQueueAppId(endpoint: string) {
  const normalized = endpoint.split("/").filter(Boolean).join("/");
  if (!normalized.includes("/")) throw new AnimationStudioError("unknown_model");
  return normalized;
}

export function falQueueUrls(endpoint: string, requestId: string) {
  const app = falQueueAppId(endpoint);
  const id = encodeURIComponent(requestId);
  const base = `https://queue.fal.run/${app}/requests/${id}`;
  return {
    statusUrl: `${base}/status`,
    resultUrl: base,
    cancelUrl: `${base}/cancel`,
  };
}

const RESULT_HOSTS = [".fal.media", ".fal.ai", ".fal.run"];

export function assertFalResultUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AnimationStudioError("unsafe_url");
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new AnimationStudioError("unsafe_url");
  }
  const host = url.hostname.toLowerCase();
  const allowed = host === "fal.media" || host === "fal.ai" || RESULT_HOSTS.some((suffix) => host.endsWith(suffix));
  if (!allowed) throw new AnimationStudioError("unsafe_url");
  return url.toString();
}

export function extractFalVideoUrl(payload: unknown): string {
  if (!payload || typeof payload !== "object") throw new AnimationStudioError("provider_result_unverified");
  const row = payload as Record<string, unknown>;
  const nested = row.payload && typeof row.payload === "object" ? row.payload as Record<string, unknown> : row;
  const video = nested.video;
  if (video && typeof video === "object" && typeof (video as { url?: unknown }).url === "string") {
    return assertFalResultUrl((video as { url: string }).url);
  }
  if (typeof nested.video_url === "string") return assertFalResultUrl(nested.video_url);
  if (typeof nested.url === "string" && String(nested.content_type || "").includes("video")) {
    return assertFalResultUrl(nested.url);
  }
  throw new AnimationStudioError("provider_result_unverified");
}

/**
 * Final billed amount comes from cost_total.
 * cost_estimate_nano_usd is the same charge in nano USD and is used only to keep precision
 * when it matches cost_total. A nano value without cost_total is not treated as a finalized bill.
 */
export function costMicrosFromBillingEvent(event: {
  request_id?: string;
  cost_total?: number;
  cost_estimate_nano_usd?: number;
}, requestId: string): bigint {
  if (!event || event.request_id !== requestId) throw new AnimationStudioError("provider_cost_unverified");
  if (typeof event.cost_total !== "number" || !Number.isFinite(event.cost_total) || event.cost_total < 0) {
    throw new AnimationStudioError("provider_cost_unverified");
  }
  const billed = BigInt(Math.round(event.cost_total * 1_000_000));
  if (typeof event.cost_estimate_nano_usd === "number" && Number.isFinite(event.cost_estimate_nano_usd)) {
    if (event.cost_estimate_nano_usd < 0) throw new AnimationStudioError("provider_cost_unverified");
    const precise = BigInt(Math.round(event.cost_estimate_nano_usd / 1000));
    const delta = billed > precise ? billed - precise : precise - billed;
    if (delta > BigInt(1)) throw new AnimationStudioError("provider_cost_unverified");
    return precise;
  }
  return billed;
}

async function falGet(url: string, errorCode: "provider_status_failed" | "provider_result_unverified" | "provider_cost_unverified") {
  let key = "";
  if (process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT === "yes") {
    key = process.env.FAL_KEY?.trim() || "test-key";
  } else {
    const { readFalCredential } = await import("../provider-secrets");
    key = await readFalCredential();
  }
  const response = await falFetch(url, {
    headers: { Authorization: `Key ${key}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new AnimationStudioError(errorCode);
  return response.json() as Promise<Record<string, unknown>>;
}

/**
 * Read a completed fal result and the billed cost. Does not submit a generation.
 * Billing events need a BILLING/FULL key; API-scoped keys often 401/403 — then we fall
 * back to the reserved estimate so Fetch can still save the video.
 */
export async function readFalMediaResult(input: {
  modelId: string;
  requestId: string;
  endpoint?: string;
  fallbackCostMicros?: bigint;
}) {
  const testTransport = process.env.ANIMATION_PAID_MEDIA_TEST_TRANSPORT === "yes";
  if (!testTransport && !(await paidMediaCallsAllowed())) {
    throw new AnimationStudioError("paid_provider_disabled");
  }
  const capability = mediaCapability(input.modelId);
  if (!capability || capability.family === "mock") throw new AnimationStudioError("unknown_model");
  const endpoint = input.endpoint || capability.endpoint;
  const urls = falQueueUrls(endpoint, input.requestId);
  const status = await falGet(urls.statusUrl, "provider_status_failed");
  if (String(status.request_id || input.requestId) !== input.requestId) {
    throw new AnimationStudioError("provider_result_unverified");
  }
  if (status.status !== "COMPLETED") throw new AnimationStudioError("provider_result_unverified");
  if (typeof status.error === "string" && status.error.trim()) {
    throw new AnimationStudioError("provider_result_unverified");
  }
  const result = await falGet(urls.resultUrl, "provider_result_unverified");
  const resultRequestId = String(result.request_id || input.requestId);
  if (resultRequestId !== input.requestId) throw new AnimationStudioError("provider_result_unverified");
  const resultUrl = extractFalVideoUrl(result);

  const billingUrl = new URL("https://api.fal.ai/v1/models/billing-events");
  billingUrl.searchParams.set("request_id", input.requestId);
  billingUrl.searchParams.set("endpoint_id", endpoint);
  billingUrl.searchParams.set("limit", "10");
  try {
    const billing = await falGet(billingUrl.toString(), "provider_cost_unverified");
    const events = Array.isArray(billing.billing_events) ? billing.billing_events as Array<{
      request_id?: string;
      cost_total?: number;
      cost_estimate_nano_usd?: number;
    }> : [];
    const match = events.find((event) => event.request_id === input.requestId);
    if (!match) throw new AnimationStudioError("provider_cost_unverified");
    return {
      requestId: input.requestId,
      resultUrl,
      costMicros: costMicrosFromBillingEvent(match, input.requestId),
      costSource: "billing" as const,
    };
  } catch (error) {
    if (
      input.fallbackCostMicros != null
      && input.fallbackCostMicros >= BigInt(0)
      && error instanceof AnimationStudioError
      && error.code === "provider_cost_unverified"
    ) {
      return {
        requestId: input.requestId,
        resultUrl,
        costMicros: input.fallbackCostMicros,
        costSource: "estimate" as const,
      };
    }
    throw error;
  }
}
