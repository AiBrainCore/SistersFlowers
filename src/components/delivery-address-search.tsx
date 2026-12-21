"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Dictionary } from "@/i18n/dictionaries";
import { formatVnd } from "@/data/products";
import type { Locale } from "@/i18n/config";
import {
  AUTOCOMPLETE_DEBOUNCE_MS,
  normalizeSearchText,
  shouldSearchAddress,
} from "@/lib/delivery-engine/search-text";

type Suggestion = { refId: string; display: string };

export type DeliveryQuoteView = {
  token: string;
  display: string;
  distanceMeters: number;
  feeVnd: number;
};

export function DeliveryAddressSearch({
  locale,
  dictionary,
  citySlug,
  subtotal,
  onQuote,
}: {
  locale: Locale;
  dictionary: Dictionary;
  citySlug: string;
  subtotal: number;
  onQuote: (quote: DeliveryQuoteView | null) => void;
}) {
  const t = dictionary.checkout;
  const listId = useId();
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);
  const [quote, setQuote] = useState<DeliveryQuoteView | null>(null);
  const seq = useRef(0);
  const lastQuery = useRef("");
  const abortRef = useRef<AbortController | null>(null);
  const skipSearch = useRef(false);

  useEffect(() => {
    if (!quote) return;
    const handle = window.setTimeout(() => {
      fetch("/api/delivery/reprice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: quote.token, subtotalVnd: subtotal }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (!data?.token) return;
          const next = { ...quote, token: data.token, feeVnd: data.feeVnd };
          setQuote(next);
          onQuote(next);
        })
        .catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(handle);
    // Reprice from the saved distance when the cart total changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  useEffect(() => {
    const query = normalizeSearchText(text);
    if (skipSearch.current || quote?.display === text || !shouldSearchAddress(query)) {
      return;
    }
    if (query === lastQuery.current) return;
    const current = ++seq.current;
    const handle = window.setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      lastQuery.current = query;
      setLoading(true);
      setError("");
      fetch("/api/delivery/autocomplete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: query, citySlug }),
        signal: controller.signal,
      })
        .then(async (res) => {
          const data = await res.json();
          if (current !== seq.current) return;
          if (!res.ok) {
            setError(t.addressError);
            setSuggestions([]);
            return;
          }
          setSuggestions(data.suggestions || []);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          if (current === seq.current) setError(t.addressError);
        })
        .finally(() => {
          if (current === seq.current) setLoading(false);
        });
    }, AUTOCOMPLETE_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [text, citySlug, quote?.display, t.addressError]);

  async function choose(refId: string, display: string) {
    skipSearch.current = true;
    abortRef.current?.abort();
    setText(display);
    setSuggestions([]);
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ citySlug, refId, subtotalVnd: subtotal }),
      });
      const data = await res.json();
      if (!res.ok || !data?.token) {
        setQuote(null);
        onQuote(null);
        setError(data?.error === "city_mismatch" ? t.cityMismatch : t.addressError);
        return;
      }
      const next = {
        token: data.token,
        display: data.display || display,
        distanceMeters: data.distanceMeters,
        feeVnd: data.feeVnd,
      };
      setQuote(next);
      setText(next.display);
      onQuote(next);
    } catch {
      setError(t.addressError);
      onQuote(null);
    } finally {
      setLoading(false);
    }
  }

  function useLocation() {
    if (!navigator.geolocation) {
      setError(t.locationDenied);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setLoading(true);
        setError("");
        try {
          const res = await fetch("/api/delivery/quote", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              citySlug,
              lat: position.coords.latitude,
              lng: position.coords.longitude,
              subtotalVnd: subtotal,
            }),
          });
          const data = await res.json();
          if (!res.ok || !data?.token) {
            setError(data?.error === "city_mismatch" ? t.cityMismatch : t.addressError);
            onQuote(null);
            return;
          }
          const next = {
            token: data.token,
            display: data.display,
            distanceMeters: data.distanceMeters,
            feeVnd: data.feeVnd,
          };
          setQuote(next);
          setText(next.display);
          onQuote(next);
        } catch {
          setError(t.addressError);
        } finally {
          setLoading(false);
        }
      },
      () => setError(t.locationDenied),
    );
  }

  return (
    <div className="space-y-3">
      <label className="block text-sm text-forest">
        {dictionary.checkout.address}
        <input
          value={text}
          onChange={(event) => {
            skipSearch.current = false;
            lastQuery.current = "";
            setQuote(null);
            onQuote(null);
            setSuggestions([]);
            setText(event.target.value);
          }}
          onKeyDown={(event) => {
            if (!suggestions.length) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((value) => Math.min(suggestions.length - 1, value + 1));
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((value) => Math.max(0, value - 1));
            }
            if (event.key === "Enter" && suggestions[active]) {
              event.preventDefault();
              void choose(suggestions[active].refId, suggestions[active].display);
            }
          }}
          placeholder={t.addressSearch}
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          className="mt-2 w-full rounded-2xl border border-forest/15 bg-white px-4 py-3 text-sm"
        />
      </label>
      <button
        type="button"
        onClick={useLocation}
        className="text-xs text-moss underline decoration-citrus/40 underline-offset-4"
      >
        {t.useLocation}
      </button>
      {loading ? <p className="text-xs text-moss">{t.addressLoading}</p> : null}
      {error ? <p className="text-xs text-rose">{error}</p> : null}
      {!loading && shouldSearchAddress(text) && !quote && suggestions.length === 0 && !error ? (
        <p className="text-xs text-moss">{t.addressEmpty}</p>
      ) : null}
      {suggestions.length > 0 ? (
        <ul id={listId} role="listbox" className="overflow-hidden rounded-2xl border border-forest/10 bg-white">
          {suggestions.map((item, index) => (
            <li key={item.refId}>
              <button
                type="button"
                role="option"
                aria-selected={index === active}
                className="block w-full px-4 py-3 text-left text-sm text-forest hover:bg-cream"
                onClick={() => void choose(item.refId, item.display)}
              >
                {item.display}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {quote ? (
        <p className="text-sm text-forest">
          {quote.feeVnd === 0 ? t.freeFee : formatVnd(quote.feeVnd, locale)}
          {" · "}
          {t.distanceNote.replace("{km}", (quote.distanceMeters / 1000).toFixed(1))}
        </p>
      ) : (
        <p className="text-xs text-moss">{t.quotePending}</p>
      )}
      <input type="hidden" name="address" value={quote?.display || ""} />
    </div>
  );
}
