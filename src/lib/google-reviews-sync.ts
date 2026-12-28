/**
 * Daily Google rating and review count sync via OpenAI web_search (uses existing OPENAI_API_KEY).
 * No Google Places API. Review quotes always come from the verified GUEST_REVIEW_POOL.
 */
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { DEFAULT_OPENAI_MODEL, searchReasoningParams } from "@/lib/openai-model";
import {
  GUEST_REVIEW_POOL,
  STUDIO_GOOGLE_PROFILES,
  latestGuestReviews,
  GOOGLE_REVIEWS_VERIFIED_AT,
  studioGoogleListingUrl,
  type GuestReview,
  type StudioGoogleProfile,
} from "@/lib/guest-reviews";

const MIN_SYNC_AGE_MS = 20 * 60 * 60 * 1000;

type StudioSyncPayload = {
  rating: number | null;
  reviewCount: number | null;
};

type SyncPayload = {
  dalat?: StudioSyncPayload;
  danang?: StudioSyncPayload;
};

function openaiKey() {
  return process.env.OPENAI_API_KEY?.trim() || "";
}

function responsesOutputText(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const b = body as Record<string, unknown>;
  if (typeof b.output_text === "string") return b.output_text;
  const output = b.output;
  if (!Array.isArray(output)) return "";
  const chunks: string[] = [];
  for (const item of output) {
    if (!item || typeof item !== "object") continue;
    const it = item as Record<string, unknown>;
    if (it.type !== "message") continue;
    const content = it.content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      if (!part || typeof part !== "object") continue;
      const p = part as Record<string, unknown>;
      if (typeof p.text === "string") chunks.push(p.text);
    }
  }
  return chunks.join("\n");
}

function extractJsonObject(text: string): SyncPayload | null {
  const trimmed = text.trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(trimmed.slice(start, end + 1)) as SyncPayload;
  } catch {
    return null;
  }
}

async function fetchReviewsViaOpenAI(): Promise<SyncPayload | null> {
  const key = openaiKey();
  if (!key) return null;

  const studios = STUDIO_GOOGLE_PROFILES.map((p) => {
    const url = studioGoogleListingUrl(p);
    return {
      id: p.slug,
      placeId: p.placeId,
      mapsUrl: url,
      address:
        p.slug === "dalat"
          ? "27T Đường Thi Sách, Cam Ly, Đà Lạt"
          : "53 Lương Nhữ Hộc, Đà Nẵng",
    };
  });

  const prompt = [
    "Look up the current Google Maps / Google Business rating and review count for these two Sisters Flowers Shop listings in Vietnam.",
    "Use web search. Prefer the exact Place ID / Maps listing URLs below (do not confuse with other flower shops).",
    JSON.stringify(studios, null, 2),
    "",
    "Return ONLY a JSON object (no markdown) with this shape:",
    '{ "dalat": { "rating": number|null, "reviewCount": number|null }, "danang": { "rating": number|null, "reviewCount": number|null } }',
    "Rules:",
    "- rating is the live average (e.g. 4.8 or 5.0).",
    "- reviewCount is the live total number of Google reviews.",
    "- Use null for any value you cannot verify for that exact listing.",
  ].join("\n");

  const model = process.env.OPENAI_REVIEWS_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      ...searchReasoningParams(model),
      tools: [
        {
          type: "web_search",
          user_location: {
            type: "approximate",
            country: "VN",
            city: "Da Nang",
          },
        },
      ],
      tool_choice: "required",
      max_tool_calls: 4,
      input: prompt,
    }),
    signal: AbortSignal.timeout(120_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    console.warn(
      "[google-reviews-sync] OpenAI HTTP",
      res.status,
      JSON.stringify(body)?.slice(0, 300),
    );
    return null;
  }
  const text = responsesOutputText(body);
  return extractJsonObject(text);
}

/** Cron entry — one OpenAI web_search call for both studios. */
export async function syncGoogleReviewsViaOpenAI(opts?: {
  force?: boolean;
}): Promise<{
  ok: boolean;
  skipped?: string;
  studios: Array<{
    id: string;
    synced: boolean;
    rating?: number | null;
    reviewCount?: number | null;
  }>;
}> {
  if (!openaiKey()) {
    return { ok: false, skipped: "missing_OPENAI_API_KEY", studios: [] };
  }

  if (!opts?.force) {
    const rows = await prisma.googlePlaceSnapshot.findMany({
      select: { id: true, syncedAt: true },
    });
    const fresh =
      rows.length >= 2 &&
      rows.every((r) => Date.now() - r.syncedAt.getTime() < MIN_SYNC_AGE_MS);
    if (fresh) {
      return { ok: true, skipped: "fresh_skip", studios: [] };
    }
  }

  const payload = await fetchReviewsViaOpenAI();
  if (!payload) {
    return { ok: false, skipped: "openai_fetch_failed", studios: [] };
  }

  const studios: Array<{
    id: string;
    synced: boolean;
    rating?: number | null;
    reviewCount?: number | null;
  }> = [];

  for (const base of STUDIO_GOOGLE_PROFILES) {
    const block = payload[base.slug] as StudioSyncPayload | undefined;
    if (!block || !base.placeId) {
      studios.push({ id: base.slug, synced: false });
      continue;
    }
    const rating =
      typeof block.rating === "number" && block.rating > 0 && block.rating <= 5
        ? Math.round(block.rating * 10) / 10
        : null;
    const reviewCount =
      typeof block.reviewCount === "number" && block.reviewCount > 0
        ? Math.round(block.reviewCount)
        : null;
    if (rating == null && reviewCount == null) {
      studios.push({ id: base.slug, synced: false });
      continue;
    }
    const previous = await prisma.googlePlaceSnapshot.findUnique({
      where: { id: base.slug },
    });
    const currentPrevious =
      previous &&
      previous.syncedAt.getTime() >= Date.parse(GOOGLE_REVIEWS_VERIFIED_AT)
        ? previous
        : null;
    const savedRating =
      rating ?? currentPrevious?.rating ?? base.rating ?? null;
    const savedCount =
      reviewCount ?? currentPrevious?.reviewCount ?? base.reviewCount ?? null;
    const reviewsJson = GUEST_REVIEW_POOL.filter((r) => r.studio === base.slug);

    await prisma.googlePlaceSnapshot.upsert({
      where: { id: base.slug },
      create: {
        id: base.slug,
        placeId: base.placeId,
        rating: savedRating,
        reviewCount: savedCount,
        reviewsJson,
        syncedAt: new Date(),
      },
      update: {
        placeId: base.placeId,
        rating: savedRating,
        reviewCount: savedCount,
        reviewsJson,
        syncedAt: new Date(),
      },
    });

    studios.push({ id: base.slug, synced: true, rating, reviewCount });
  }

  return { ok: true, studios };
}

async function loadFromDbUncached(): Promise<{
  profiles: StudioGoogleProfile[];
  reviewPool: GuestReview[];
}> {
  const rows = await prisma.googlePlaceSnapshot.findMany({
    select: { id: true, rating: true, reviewCount: true, syncedAt: true },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const profiles = STUDIO_GOOGLE_PROFILES.map((base) => {
    const snap = byId.get(base.slug);
    if (
      !snap ||
      (snap.reviewCount == null && snap.rating == null) ||
      snap.syncedAt.getTime() < Date.parse(GOOGLE_REVIEWS_VERIFIED_AT)
    ) {
      return base;
    }
    return {
      ...base,
      rating: snap.rating ?? base.rating,
      reviewCount: snap.reviewCount ?? base.reviewCount,
    };
  });

  return { profiles, reviewPool: GUEST_REVIEW_POOL };
}

export const getStudioGoogleFromDb = unstable_cache(
  loadFromDbUncached,
  ["studio-google-openai-db-v3"],
  { revalidate: 60 * 15, tags: ["google-reviews"] },
);

export async function pickHomepageGuestReviews(count = 3) {
  return latestGuestReviews(count, GUEST_REVIEW_POOL);
}
