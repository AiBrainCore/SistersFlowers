/**
 * Google studio reviews — **daily sync**, not per pageview.
 *
 * Cron (`/api/cron/google-reviews`) calls Places API once per studio (~2
 * requests/day), stores rating/count/5★ quotes in GooglePlaceSnapshot.
 * Homepage reads only from DB (+ curated fallback). Cost stays tiny.
 */
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import {
  GUEST_REVIEW_POOL,
  STUDIO_GOOGLE_PROFILES,
  pickGuestReviews,
  type GuestReview,
  type StudioGoogleProfile,
} from "@/lib/guest-reviews";

const FIELD_MASK = "id,displayName,rating,userRatingCount,reviews";
/** Skip Places fetch if snapshot is newer than this (default 20h). */
const MIN_SYNC_AGE_MS = 20 * 60 * 60 * 1000;

type PlacesReview = {
  rating?: number;
  text?: { text?: string };
  originalText?: { text?: string };
  authorAttribution?: { displayName?: string };
};

type PlaceDetails = {
  rating?: number;
  userRatingCount?: number;
  reviews?: PlacesReview[];
};

function apiKey() {
  return (
    process.env.GOOGLE_PLACES_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    ""
  );
}

async function fetchPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
  const key = apiKey();
  if (!key || !placeId) return null;
  const url = `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`;
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn(
        `[google-places] ${placeId} HTTP ${res.status}: ${body.slice(0, 200)}`,
      );
      return null;
    }
    return (await res.json()) as PlaceDetails;
  } catch (error) {
    console.warn(`[google-places] ${placeId} fetch failed`, error);
    return null;
  }
}

function reviewsFromPlace(
  place: PlaceDetails,
  studio: "dalat" | "danang",
  meta: string,
): GuestReview[] {
  const out: GuestReview[] = [];
  for (const [i, row] of (place.reviews || []).entries()) {
    const stars = Math.round(row.rating ?? 0);
    if (stars !== 5) continue;
    const quote = (row.originalText?.text || row.text?.text || "").trim();
    const name = (row.authorAttribution?.displayName || "").trim();
    if (!quote || !name) continue;
    out.push({
      id: `live-google-${studio}-${i}`,
      quote,
      name: name.split(/\s+/)[0] || name,
      meta,
      stars: 5,
      source: "google",
      studio,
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
    });
  }
  return out;
}

/** Pull Places once per studio and upsert snapshots. Safe to call daily. */
export async function syncGooglePlaceSnapshots(opts?: {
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
    error?: string;
  }>;
}> {
  const key = apiKey();
  if (!key) {
    return {
      ok: false,
      skipped: "missing_GOOGLE_PLACES_API_KEY",
      studios: [],
    };
  }

  const studios: Array<{
    id: string;
    synced: boolean;
    rating?: number | null;
    reviewCount?: number | null;
    quotes: number;
    error?: string;
  }> = [];

  for (const base of STUDIO_GOOGLE_PROFILES) {
    if (!base.placeId) {
      studios.push({ id: base.slug, synced: false, quotes: 0, error: "no_place_id" });
      continue;
    }

    if (!opts?.force) {
      const existing = await prisma.googlePlaceSnapshot.findUnique({
        where: { id: base.slug },
        select: { syncedAt: true },
      });
      if (
        existing &&
        Date.now() - existing.syncedAt.getTime() < MIN_SYNC_AGE_MS
      ) {
        studios.push({
          id: base.slug,
          synced: false,
          quotes: 0,
          error: "fresh_skip",
        });
        continue;
      }
    }

    const place = await fetchPlaceDetails(base.placeId);
    if (!place) {
      studios.push({
        id: base.slug,
        synced: false,
        quotes: 0,
        error: "fetch_failed",
      });
      continue;
    }

    const meta = base.slug === "dalat" ? "Đà Lạt" : "Đà Nẵng";
    const quotes = reviewsFromPlace(place, base.slug, meta);
    const rating =
      typeof place.rating === "number" && place.rating > 0
        ? Math.round(place.rating * 10) / 10
        : null;
    const reviewCount =
      typeof place.userRatingCount === "number" && place.userRatingCount > 0
        ? place.userRatingCount
        : null;

    await prisma.googlePlaceSnapshot.upsert({
      where: { id: base.slug },
      create: {
        id: base.slug,
        placeId: base.placeId,
        rating,
        reviewCount,
        reviewsJson: quotes,
        syncedAt: new Date(),
      },
      update: {
        placeId: base.placeId,
        rating,
        reviewCount,
        reviewsJson: quotes,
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

async function loadStudioGoogleFromDbUncached(): Promise<{
  profiles: StudioGoogleProfile[];
  reviewPool: GuestReview[];
  fromDb: boolean;
}> {
  const rows = await prisma.googlePlaceSnapshot.findMany();
  const byId = new Map(rows.map((r) => [r.id, r]));
  const profiles: StudioGoogleProfile[] = [];
  const liveReviews: GuestReview[] = [];
  let fromDb = false;

  for (const base of STUDIO_GOOGLE_PROFILES) {
    const snap = byId.get(base.slug);
    if (!snap || (snap.reviewCount == null && snap.rating == null)) {
      profiles.push(base);
      continue;
    }
    fromDb = true;
    profiles.push({
      ...base,
      rating: snap.rating ?? base.rating,
      reviewCount: snap.reviewCount ?? base.reviewCount,
    });
    liveReviews.push(...asGuestReviews(snap.reviewsJson));
  }

  return {
    profiles,
    reviewPool: liveReviews.length > 0 ? liveReviews : GUEST_REVIEW_POOL,
    fromDb,
  };
}

/** Homepage read path — DB only (no Places call). Cached a few minutes. */
export const getLiveStudioGoogle = unstable_cache(
  loadStudioGoogleFromDbUncached,
  ["studio-google-from-db-v1"],
  { revalidate: 60 * 15, tags: ["google-reviews"] },
);

export async function pickHomepageGuestReviews(count = 3) {
  const { reviewPool } = await getLiveStudioGoogle();
  return pickGuestReviews(count, undefined, reviewPool);
}
