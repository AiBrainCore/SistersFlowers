"use client";

import { useEffect, useState, useTransition } from "react";
import type { Locale } from "@/i18n/config";
import type { ProductEngagement } from "@/lib/product-votes";

type Labels = {
  love: string;
  loved: string;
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
  /** Smaller control for catalog cards (stops Link navigation). */
  compact?: boolean;
}) {
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [flash, setFlash] = useState(false);

  // Keep public counts in sync when RSC refreshes / navigation reuses the client.
  useEffect(() => {
    setState(initial);
  }, [
    initial.likeCount,
    initial.ratingCount,
    initial.ratingAverage,
    initial.liked,
    initial.myStars,
  ]);

  function vote(action: "like" | "rate", stars?: number) {
    startTransition(async () => {
      try {
        const res = await fetch("/api/products/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId,
            slug,
            action,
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
        setState({
          likeCount: data.likeCount ?? 0,
          ratingCount: data.ratingCount ?? 0,
          ratingAverage: data.ratingAverage ?? null,
          liked: Boolean(data.liked),
          myStars: data.myStars ?? null,
        });
        setFlash(true);
        window.setTimeout(() => setFlash(false), 1200);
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
          ? "flex flex-col gap-1.5"
          : "mt-4 flex flex-col gap-3 border-t border-forest/10 pt-4"
      }
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={pending}
          aria-pressed={state.liked}
          aria-label={state.liked ? labels.loved : labels.love}
          title={state.liked ? labels.loved : labels.love}
          onClick={() => vote("like")}
          className={
            compact
              ? `inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-full border px-2.5 text-xs transition ${
                  state.liked
                    ? "border-citrus/50 bg-citrus/15 text-citrus"
                    : "border-forest/15 bg-white/90 text-forest/80 hover:border-citrus/40 hover:text-citrus"
                }`
              : `inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition ${
                  state.liked
                    ? "border-citrus/55 bg-citrus/12 text-citrus"
                    : "border-forest/15 bg-white text-forest hover:border-citrus/40 hover:text-citrus"
                }`
          }
        >
          <HeartIcon filled={state.liked} />
          <span className="tabular-nums">{state.likeCount}</span>
          {!compact ? (
            <span className="text-xs tracking-wide uppercase opacity-80">
              {state.liked ? labels.loved : labels.love}
            </span>
          ) : null}
        </button>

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
            return (
              <button
                key={n}
                type="button"
                disabled={pending}
                aria-label={`${labels.rate} ${n}`}
                onClick={() => vote("rate", n)}
                className={
                  compact
                    ? "inline-flex h-8 w-8 items-center justify-center text-citrus/90 transition hover:scale-105 disabled:opacity-60"
                    : "inline-flex h-11 w-11 items-center justify-center rounded-full text-citrus transition hover:bg-citrus/10 disabled:opacity-60"
                }
              >
                <StarIcon filled={filled} />
              </button>
            );
          })}
        </div>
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
          <span className="ml-2 text-citrus">{labels.thanks}</span>
        ) : null}
      </p>
    </div>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={filled ? "h-4 w-4 fill-current" : "h-4 w-4 fill-none"}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 20s-7-4.35-7-9.2A3.8 3.8 0 0 1 12 7.2a3.8 3.8 0 0 1 7 3.6C19 15.65 12 20 12 20Z"
      />
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={filled ? "h-4 w-4 fill-current" : "h-4 w-4 fill-none"}
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <path
        strokeLinejoin="round"
        d="m12 3.6 2.4 4.86 5.36.78-3.88 3.78.92 5.34L12 15.9l-4.8 2.46.92-5.34-3.88-3.78 5.36-.78L12 3.6Z"
      />
    </svg>
  );
}
