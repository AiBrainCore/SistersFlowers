import {
  INDEXNOW_ENDPOINT,
  INDEXNOW_HOST,
  INDEXNOW_MAX_ATTEMPTS,
  INDEXNOW_TIMEOUT_MS,
  indexNowCanSend,
  indexNowEnabled,
  indexNowKey,
  indexNowKeyLocation,
} from "@/lib/indexnow/config";
import { chunkUrls, normalizeIndexNowUrls } from "@/lib/indexnow/urls";

export type IndexNowAttempt = {
  ok: boolean;
  status: number | null;
  retryable: boolean;
  error?: string;
  urls: string[];
};

export type IndexNowBatchResult = {
  urls: string[];
  ok: boolean;
  retryable: boolean;
  status: number | null;
  error?: string;
};

export type IndexNowSubmitResult = {
  submitted: boolean;
  skipped?: string;
  attempts: IndexNowAttempt[];
  batches: IndexNowBatchResult[];
};

type FetchLike = (
  input: string,
  init: RequestInit,
) => Promise<{ status: number; ok: boolean }>;

function classify(status: number): { ok: boolean; retryable: boolean } {
  if (status === 200 || status === 202) return { ok: true, retryable: false };
  if (status === 429 || status >= 500) return { ok: false, retryable: true };
  return { ok: false, retryable: false };
}

function backoffMs(attempt: number) {
  const base = Math.min(30_000, 400 * 2 ** attempt);
  const jitter = Math.floor(Math.random() * 200);
  return base + jitter;
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function submitIndexNowUrls(
  urls: string[],
  options?: {
    fetchImpl?: FetchLike;
    sleepImpl?: (ms: number) => Promise<void>;
    force?: boolean;
  },
): Promise<IndexNowSubmitResult> {
  const normalized = normalizeIndexNowUrls(urls);
  if (!normalized.length) {
    return { submitted: false, skipped: "no_valid_urls", attempts: [], batches: [] };
  }
  if (!options?.force && !indexNowEnabled()) {
    return { submitted: false, skipped: "disabled", attempts: [], batches: [] };
  }
  if (!options?.force && !indexNowCanSend()) {
    return {
      submitted: false,
      skipped: "non_production",
      attempts: [],
      batches: [],
    };
  }

  const fetchImpl = options?.fetchImpl || fetch;
  const sleepImpl = options?.sleepImpl || sleep;
  const attempts: IndexNowAttempt[] = [];
  const batches: IndexNowBatchResult[] = [];

  for (const batch of chunkUrls(normalized)) {
    let done = false;
    let batchResult: IndexNowBatchResult = {
      urls: batch,
      ok: false,
      retryable: true,
      status: null,
      error: "not_attempted",
    };
    for (let attempt = 0; attempt < INDEXNOW_MAX_ATTEMPTS; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), INDEXNOW_TIMEOUT_MS);
      try {
        const response = await fetchImpl(INDEXNOW_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify({
            host: INDEXNOW_HOST,
            key: indexNowKey(),
            keyLocation: indexNowKeyLocation(),
            urlList: batch,
          }),
          signal: controller.signal,
        });
        const verdict = classify(response.status);
        attempts.push({
          ok: verdict.ok,
          status: response.status,
          retryable: verdict.retryable,
          urls: batch,
          error: verdict.ok ? undefined : `http_${response.status}`,
        });
        batchResult = {
          urls: batch,
          ok: verdict.ok,
          retryable: verdict.retryable,
          status: response.status,
          error: verdict.ok ? undefined : `http_${response.status}`,
        };
        if (verdict.ok || !verdict.retryable) {
          done = true;
          break;
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "network_error";
        attempts.push({
          ok: false,
          status: null,
          retryable: true,
          urls: batch,
          error: message,
        });
        batchResult = {
          urls: batch,
          ok: false,
          retryable: true,
          status: null,
          error: message,
        };
      } finally {
        clearTimeout(timer);
      }
      if (attempt < INDEXNOW_MAX_ATTEMPTS - 1) {
        await sleepImpl(backoffMs(attempt));
      }
    }
    if (!done && batchResult.ok) {
      batchResult = { ...batchResult, ok: false, retryable: true };
    }
    batches.push(batchResult);
  }

  return {
    submitted: batches.some((item) => item.ok),
    attempts,
    batches,
  };
}
