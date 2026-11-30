/**
 * Live Google Place Details for studio GBP listings.
 * Requires GOOGLE_PLACES_API_KEY (Places API New — Place Details).
 * Falls back to curated STUDIO_GOOGLE_PROFILES / GUEST_REVIEW_POOL when unset or failing.
 */
import { unstable_cache } from "next/cache";
import {
  GUEST_REVIEW_POOL,
  STUDIO_GOOGLE_PROFILES,
  pickGuestReviews,
  type GuestReview,
  type StudioGoogleProfile,
} from "@/lib/guest-reviews";

const FIELD_MASK = "id,displayName,rating,userRatingCount,reviews";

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

async function loadLiveStudioGoogleUncached(): Promise<{
  profiles: StudioGoogleProfile[];
  reviewPool: GuestReview[];
  live: boolean;
}> {
  const key = apiKey();
  if (!key) {
    return {
      profiles: STUDIO_GOOGLE_PROFILES,
      reviewPool: GUEST_REVIEW_POOL,
      live: false,
    };
  }

  const profiles: StudioGoogleProfile[] = [];
  const liveReviews: GuestReview[] = [];
  let anyLive = false;

  for (const base of STUDIO_GOOGLE_PROFILES) {
    if (!base.placeId) {
      profiles.push(base);
      continue;
    }
    const place = await fetchPlaceDetails(base.placeId);
    if (!place) {
      profiles.push(base);
      continue;
    }
    anyLive = true;
    const rating =
      typeof place.rating === "number" && place.rating > 0
        ? Math.round(place.rating * 10) / 10
        : base.rating;
    const reviewCount =
      typeof place.userRatingCount === "number" && place.userRatingCount > 0
        ? place.userRatingCount
        : base.reviewCount;
    profiles.push({
      ...base,
      rating,
      reviewCount,
    });
    const meta = base.slug === "dalat" ? "Đà Lạt" : "Đà Nẵng";
    liveReviews.push(...reviewsFromPlace(place, base.slug, meta));
  }

  return {
    profiles,
    reviewPool: liveReviews.length > 0 ? liveReviews : GUEST_REVIEW_POOL,
    live: anyLive,
  };
}

/** Cached ~6h — Places Details is billed per request. */
export const getLiveStudioGoogle = unstable_cache(
  loadLiveStudioGoogleUncached,
  ["live-studio-google-reviews-v1"],
  { revalidate: 60 * 60 * 6, tags: ["google-reviews"] },
);

export async function pickHomepageGuestReviews(count = 3) {
  const { reviewPool } = await getLiveStudioGoogle();
  return pickGuestReviews(count, undefined, reviewPool);
}
