"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import type { ProductEngagement } from "@/lib/product-votes";

/** Classic rating yellow — not brand citrus (avoids looking like a CTA). */
const STAR_YELLOW = "#E8B923";
const STAR_YELLOW_MUTED = "color-mix(in srgb, #E8B923 45%, #5C574F)";

type Labels = {
  rate: string;
  ratings: string;
  thanks: string;
};

export function ProductEngagementBar({
  productId,
  slug,
  locale,
  initial,
  labels,
  compact = false,
}: {
  productId: string;
  slug: string;
  locale: Locale;
  initial: ProductEngagement;
  labels: Labels;
  /** Smaller control for catalog cards. */
  compact?: boolean;
}) {
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [flash, setFlash] = useState(false);
  const productIdRef = useRef(productId);
  const flashTimerRef = useRef<number | null>(null);

  // Soft-nav between PDPs reuses this client island — hard-reset when the
  // product changes so stars/likes from the previous bouquet do not stick.
  useEffect(() => {
    const switched = productIdRef.current !== productId;
    productIdRef.current = productId;
    if (switched) {
      setState(initial);
      setFlash(false);
      return;
    }
    // Same product: keep public counts in sync when RSC refreshes.
    // Prefer the richer of client vs server so a stale RSC payload cannot wipe
    // a vote the guest just cast (before cache catch-up).
    setState((prev) => {
      const ratingCount = Math.max(prev.ratingCount, initial.ratingCount);
      const preferInitialAvg =
        initial.ratingAverage != null &&
        (prev.ratingAverage == null ||
          initial.ratingCount >= prev.ratingCount);
      return {
        likeCount: Math.max(prev.likeCount, initial.likeCount),
        ratingCount,
        ratingAverage: preferInitialAvg
          ? initial.ratingAverage
          : (prev.ratingAverage ?? initial.ratingAverage),
        liked: initial.liked || prev.liked,
        myStars: initial.myStars ?? prev.myStars,
      };
    });
  }, [
    productId,
    initial.likeCount,
    initial.ratingCount,
    initial.ratingAverage,
    initial.liked,
    initial.myStars,
  ]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current != null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  function rate(stars: number) {
    startTransition(async () => {
      try {
        const res = await fetch("/api/products/vote", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId,
            slug,
            action: "rate",
            stars,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          likeCount?: number;
          ratingCount?: number;
          ratingAverage?: number | null;
          liked?: boolean;
          myStars?: number | null;
        };
        if (!res.ok || !data.ok) return;
        setState((prev) => ({
          likeCount: data.likeCount ?? prev.likeCount,
          ratingCount: data.ratingCount ?? 0,
          ratingAverage: data.ratingAverage ?? null,
          liked: Boolean(data.liked),
          myStars: data.myStars ?? null,
        }));
        setFlash(true);
        if (flashTimerRef.current != null) {
          window.clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = window.setTimeout(() => setFlash(false), 1200);
      } catch {
        /* ignore network blips */
      }
    });
  }

  const avgLabel =
    state.ratingAverage != null
      ? locale === "vi"
        ? state.ratingAverage.toFixed(1).replace(".", ",")
        : state.ratingAverage.toFixed(1)
      : null;

  return (
    <div
      className={
        compact
          ? "flex flex-col gap-1"
          : "mt-4 flex flex-col gap-2.5 border-t border-forest/10 pt-4"
      }
    >
      <div
        className={
          compact
            ? "inline-flex items-center gap-0.5"
            : "inline-flex items-center gap-1"
        }
        role="group"
        aria-label={labels.rate}
      >
        {[1, 2, 3, 4, 5].map((n) => {
          const filled =
            (state.myStars != null && n <= state.myStars) ||
            (state.myStars == null &&
              state.ratingAverage != null &&
              n <= Math.round(state.ratingAverage));
          // Fifth star is the default “tap here” cue — slightly larger hit + glyph.
          const isFifth = n === 5;
          return (
            <button
              key={n}
              type="button"
              disabled={pending}
              aria-label={`${labels.rate} ${n}`}
              onClick={() => rate(n)}
              className={
                compact
                  ? isFifth
                    ? "inline-flex h-10 w-10 items-center justify-center transition hover:scale-105 disabled:opacity-60"
                    : "inline-flex h-9 w-9 items-center justify-center transition hover:scale-105 disabled:opacity-60"
                  : isFifth
                    ? "inline-flex h-12 w-12 items-center justify-center rounded-full transition hover:bg-amber-400/10 disabled:opacity-60"
                    : "inline-flex h-11 w-11 items-center justify-center rounded-full transition hover:bg-amber-400/10 disabled:opacity-60"
              }
            >
              <StarIcon
                filled={filled}
                size={
                  isFifth
                    ? compact
                      ? "lg"
                      : "xl"
                    : compact
                      ? "md"
                      : "lg"
                }
              />
            </button>
          );
        })}
      </div>

      <p
        className={
          compact
            ? "text-[10px] leading-4 text-moss/80"
            : "text-xs leading-5 text-moss"
        }
      >
        {avgLabel && state.ratingCount > 0 ? (
          <>
            <span className="font-medium text-forest">{avgLabel}</span>
            {" · "}
            {state.ratingCount} {labels.ratings}
          </>
        ) : (
          labels.rate
        )}
        {flash ? (
          <span className="ml-2" style={{ color: STAR_YELLOW }}>
            {labels.thanks}
          </span>
        ) : null}
      </p>
    </div>
  );
}

function StarIcon({
  filled,
  size,
}: {
  filled: boolean;
  size: "md" | "lg" | "xl";
}) {
  const dim =
    size === "xl" ? "h-7 w-7" : size === "lg" ? "h-6 w-6" : "h-5 w-5";
  return (
    <svg
      viewBox="0 0 24 24"
      className={dim}
      fill={filled ? STAR_YELLOW : "none"}
      stroke={filled ? STAR_YELLOW : STAR_YELLOW_MUTED}
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        strokeLinejoin="round"
        d="m12 3.6 2.4 4.86 5.36.78-3.88 3.78.92 5.34L12 15.9l-4.8 2.46.92-5.34-3.88-3.78 5.36-.78L12 3.6Z"
      />
    </svg>
  );
}
