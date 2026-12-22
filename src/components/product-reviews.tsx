"use client";

import { useState, type FormEvent } from "react";
import type { Locale } from "@/i18n/config";
import type { PublicProductReview } from "@/lib/product-reviews";

const STAR_YELLOW = "#E8B923";

type Labels = {
  title: string;
  intro: string;
  name: string;
  namePlaceholder: string;
  text: string;
  textPlaceholder: string;
  submit: string;
  pending: string;
  thanks: string;
  errorShort: string;
  errorGeneric: string;
  guest: string;
  empty: string;
  starsLabel: string;
};

export function ProductReviews({
  productId,
  slug,
  locale,
  initialStars,
  reviews,
  labels,
}: {
  productId: string;
  slug: string;
  locale: Locale;
  initialStars: number | null;
  reviews: PublicProductReview[];
  labels: Labels;
}) {
  const [stars, setStars] = useState(initialStars || 5);
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (status === "saving") return;
    setStatus("saving");
    setError("");
    try {
      const res = await fetch("/api/products/review", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId,
          slug,
          stars,
          body: text,
          displayName: name,
          locale,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setError(data.error === "too_short" ? labels.errorShort : labels.errorGeneric);
        return;
      }
      setStatus("done");
      setText("");
    } catch {
      setStatus("error");
      setError(labels.errorGeneric);
    }
  }

  return (
    <section className="mt-8 border-t border-forest/10 pt-6" aria-labelledby="product-reviews-title">
      <h2 id="product-reviews-title" className="serif text-2xl text-forest">
        {labels.title}
      </h2>
      <p className="mt-2 max-w-xl text-sm leading-6 text-moss">{labels.intro}</p>

      <form onSubmit={onSubmit} className="mt-4 max-w-xl space-y-3">
        <div className="flex items-center gap-1" role="group" aria-label={labels.starsLabel}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${labels.starsLabel} ${n}`}
              aria-pressed={stars === n}
              onClick={() => setStars(n)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-amber-400/10"
            >
              <span style={{ color: n <= stars ? STAR_YELLOW : "#5C574F", fontSize: 22 }}>
                {n <= stars ? "★" : "☆"}
              </span>
            </button>
          ))}
        </div>
        <label className="block text-sm text-forest">
          {labels.name}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder={labels.namePlaceholder}
            className="mt-1 w-full rounded-2xl border border-forest/15 bg-white px-4 py-3 text-sm"
          />
        </label>
        <label className="block text-sm text-forest">
          {labels.text}
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={800}
            required
            rows={3}
            placeholder={labels.textPlaceholder}
            className="mt-1 w-full rounded-2xl border border-forest/15 bg-white px-4 py-3 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={status === "saving"}
          className="inline-flex min-h-11 items-center rounded-full bg-citrus px-5 text-sm font-medium text-white disabled:opacity-60"
        >
          {labels.submit}
        </button>
        {status === "done" ? (
          <p className="text-sm text-forest" role="status">
            {labels.thanks}
          </p>
        ) : null}
        {status === "error" ? (
          <p className="text-sm text-rose" role="alert">
            {error}
          </p>
        ) : null}
        {status === "idle" ? (
          <p className="text-xs text-moss">{labels.pending}</p>
        ) : null}
      </form>

      {reviews.length ? (
        <ul className="mt-6 space-y-4">
          {reviews.map((review) => (
            <li
              key={review.id}
              id={`review-${review.id}`}
              className="rounded-2xl border border-forest/10 bg-white px-4 py-3"
            >
              <p className="text-sm font-medium text-forest">
                {review.displayName || labels.guest}
                <span className="ml-2 font-normal" style={{ color: STAR_YELLOW }}>
                  {"★".repeat(review.stars)}
                  <span className="text-moss/50">{"★".repeat(5 - review.stars)}</span>
                </span>
              </p>
              <p className="mt-1 text-sm leading-6 text-moss">{review.body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-sm text-moss">{labels.empty}</p>
      )}
    </section>
  );
}
