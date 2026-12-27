/**
 * Daily Google review sync via OpenAI web_search (uses existing OPENAI_API_KEY).
 * No Google Places API. Homepage reads only from GooglePlaceSnapshot.
 */
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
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
  reviews: Array<{
    name: string;
    quote: string;
    stars: number;
    publishedAt?: string | null;
  }>;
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
    "Look up the current Google Maps / Google Business reviews for these two Sisters Flowers Shop listings in Vietnam.",
    "Use web search. Prefer the exact Place ID / Maps listing URLs below (do not confuse with other flower shops).",
    JSON.stringify(studios, null, 2),
    "",
    "Return ONLY a JSON object (no markdown) with this shape:",
    "{",
    '  "dalat": { "rating": number|null, "reviewCount": number|null, "reviews": [ {"name":"string","quote":"string","stars":5,"publishedAt":"YYYY-MM-DD or null"} ] },',
    '  "danang": { "rating": number|null, "reviewCount": number|null, "reviews": [ {"name":"string","quote":"string","stars":5,"publishedAt":"YYYY-MM-DD or null"} ] }',
    "}",
    "Rules:",
    "- rating is the live average (e.g. 4.8 or 5.0).",
    "- reviewCount is the live total number of Google reviews.",
    "- reviews: up to 5 of the newest verbatim 5-star quotes only, newest first, original language, short author first name.",
    "- publishedAt: the actual publication date in YYYY-MM-DD format, or null if unknown. Never invent dates.",
    "- Never invent quotes. If you cannot verify text, return an empty reviews array but still set rating/reviewCount if visible.",
  ].join("\n");

  const model = process.env.OPENAI_REVIEWS_MODEL?.trim() || "gpt-4.1-mini";
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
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
      input: prompt,
      temperature: 0.1,
    }),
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

function normalizeQuotes(
  studio: "dalat" | "danang",
  rows: StudioSyncPayload["reviews"] | undefined,
): GuestReview[] {
  const meta = studio === "dalat" ? "Đà Lạt" : "Đà Nẵng";
  const out: GuestReview[] = [];
  for (const [i, row] of (rows || []).entries()) {
    const stars = Math.round(Number(row.stars) || 0);
    if (stars !== 5) continue;
    const quote = String(row.quote || "").trim();
    const name = String(row.name || "").trim();
    if (!quote || !name) continue;
    out.push({
      id: `openai-google-${studio}-${i}`,
      quote,
      name: name.split(/\s+/)[0] || name,
      meta,
      stars: 5,
      source: "google",
      studio,
      ...(typeof row.publishedAt === "string" &&
      Number.isFinite(Date.parse(row.publishedAt))
        ? { publishedAt: new Date(row.publishedAt).toISOString() }
        : {}),
    });
  }
  return out;
}

function asGuestReviews(raw: unknown): GuestReview[] {
  if (!Array.isArray(raw)) return [];
  const out: GuestReview[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Partial<GuestReview>;
    if (
      typeof r.id !== "string" ||
      typeof r.quote !== "string" ||
      typeof r.name !== "string" ||
      typeof r.meta !== "string" ||
      (r.stars !== 5 && r.stars !== 4) ||
      (r.studio !== "dalat" && r.studio !== "danang" && r.studio !== "both")
    ) {
      continue;
    }
    out.push({
      id: r.id,
      quote: r.quote,
      name: r.name,
      meta: r.meta,
      stars: r.stars,
      source: r.source === "studio" ? "studio" : "google",
      studio: r.studio,
      ...(typeof r.publishedAt === "string" &&
      Number.isFinite(Date.parse(r.publishedAt))
        ? { publishedAt: r.publishedAt }
        : {}),
    });
  }
  return out;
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
    quotes: number;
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
    quotes: number;
  }> = [];

  for (const base of STUDIO_GOOGLE_PROFILES) {
    const block = payload[base.slug] as StudioSyncPayload | undefined;
    if (!block || !base.placeId) {
      studios.push({ id: base.slug, synced: false, quotes: 0 });
      continue;
    }
    const rating =
      typeof block.rating === "number" && block.rating > 0
        ? Math.round(block.rating * 10) / 10
        : null;
    const reviewCount =
      typeof block.reviewCount === "number" && block.reviewCount > 0
        ? Math.round(block.reviewCount)
        : null;
    const quotes = normalizeQuotes(
      base.slug,
      Array.isArray(block.reviews) ? block.reviews.filter(Boolean) : [],
    );
    if (rating == null && reviewCount == null && quotes.length === 0) {
      studios.push({ id: base.slug, synced: false, quotes: 0 });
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
    const known = GUEST_REVIEW_POOL.filter((r) => r.studio === base.slug);
    const candidates = [
      ...quotes,
      ...asGuestReviews(currentPrevious?.reviewsJson),
      ...known,
    ];
    // Keep known publication dates when a later lookup omits them.
    const key = (r: GuestReview) => r.quote.replace(/\s+/g, " ").trim();
    const dates = new Map<string, string>();
    for (const r of candidates) {
      if (r.publishedAt && !dates.has(key(r))) dates.set(key(r), r.publishedAt);
    }
    const merged = latestGuestReviews(
      20,
      candidates.map((r) => ({
        ...r,
        ...(dates.has(key(r)) ? { publishedAt: dates.get(key(r)) } : {}),
      })),
    );
    const savedRating =
      rating ?? currentPrevious?.rating ?? base.rating ?? null;
    const savedCount =
      reviewCount ?? currentPrevious?.reviewCount ?? base.reviewCount ?? null;

    await prisma.googlePlaceSnapshot.upsert({
      where: { id: base.slug },
      create: {
        id: base.slug,
        placeId: base.placeId,
        rating: savedRating,
        reviewCount: savedCount,
        reviewsJson: merged,
        syncedAt: new Date(),
      },
      update: {
        placeId: base.placeId,
        rating: savedRating,
        reviewCount: savedCount,
        reviewsJson: merged,
        syncedAt: new Date(),
      },
    });

    studios.push({
      id: base.slug,
      synced: true,
      rating,
      reviewCount,
      quotes: quotes.length,
    });
  }

  return { ok: true, studios };
}

async function loadFromDbUncached(): Promise<{
  profiles: StudioGoogleProfile[];
  reviewPool: GuestReview[];
}> {
  const rows = await prisma.googlePlaceSnapshot.findMany();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const profiles: StudioGoogleProfile[] = [];
  const live: GuestReview[] = [];

  for (const base of STUDIO_GOOGLE_PROFILES) {
    const snap = byId.get(base.slug);
    if (
      !snap ||
      (snap.reviewCount == null && snap.rating == null) ||
      snap.syncedAt.getTime() < Date.parse(GOOGLE_REVIEWS_VERIFIED_AT)
    ) {
      profiles.push(base);
      live.push(...GUEST_REVIEW_POOL.filter((r) => r.studio === base.slug));
      continue;
    }
    profiles.push({
      ...base,
      rating: snap.rating ?? base.rating,
      reviewCount: snap.reviewCount ?? base.reviewCount,
    });
    const quotes = asGuestReviews(snap.reviewsJson);
    live.push(
      ...(quotes.length
        ? quotes
        : GUEST_REVIEW_POOL.filter((r) => r.studio === base.slug)),
    );
  }

  return {
    profiles,
    reviewPool: live,
  };
}

export const getStudioGoogleFromDb = unstable_cache(
  loadFromDbUncached,
  ["studio-google-openai-db-v2"],
  { revalidate: 60 * 15, tags: ["google-reviews"] },
);

export async function pickHomepageGuestReviews(count = 3) {
  const { reviewPool } = await getStudioGoogleFromDb();
  return latestGuestReviews(count, reviewPool);
}
