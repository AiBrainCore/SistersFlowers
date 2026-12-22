"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { AdminDictionary, AdminLocale } from "@/i18n/admin-dictionaries";
import {
  AUTOCOMPLETE_DEBOUNCE_MS,
  normalizeSearchText,
  shouldSearchAddress,
} from "@/lib/delivery-engine/search-text";

type Suggestion = { refId: string; display: string };

export type AdminDeliveryQuoteView = {
  token: string;
  display: string;
  distanceMeters: number;
  feeVnd: number;
};

function money(n: number, locale: AdminLocale) {
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US").format(
    Math.max(0, Math.round(n)),
  );
}

export function AdminDeliveryAddressSearch({
  locale,
  t,
  citySlug,
  subtotal,
  initialAddress,
  initialFee,
  initialDistanceMeters,
  keepSavedAddress,
  onQuote,
}: {
  locale: AdminLocale;
  t: AdminDictionary;
  citySlug: string;
  subtotal: number;
  initialAddress?: string;
  initialFee?: number | null;
  initialDistanceMeters?: number | null;
  /** Edit mode: the saved address stays valid until staff types a new one. */
  keepSavedAddress?: boolean;
  onQuote: (quote: AdminDeliveryQuoteView | null, kept: boolean) => void;
}) {
  const listId = useId();
  const savedAddress = (initialAddress || "").trim();
  const [text, setText] = useState(savedAddress);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);
  const [quote, setQuote] = useState<AdminDeliveryQuoteView | null>(null);
  const [kept, setKept] = useState(Boolean(keepSavedAddress && savedAddress));
  const seq = useRef(0);
  const lastQuery = useRef("");
  const abortRef = useRef<AbortController | null>(null);
  const skipSearch = useRef(Boolean(keepSavedAddress && savedAddress));

  useEffect(() => {
    onQuote(quote, kept);
    // Parent stores the latest quote for totals and submit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote, kept]);

  useEffect(() => {
    if (!quote) return;
    const handle = window.setTimeout(() => {
      fetch("/api/admin/delivery/reprice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: quote.token, subtotalVnd: subtotal }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (!data?.token) return;
          setQuote((current) =>
            current
              ? { ...current, token: data.token, feeVnd: data.feeVnd }
              : current,
          );
        })
        .catch(() => undefined);
    }, 250);
    return () => window.clearTimeout(handle);
    // Reprice from the saved distance when the order total changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotal]);

  useEffect(() => {
    const query = normalizeSearchText(text);
    if (
      skipSearch.current ||
      quote?.display === text ||
      (kept && text === savedAddress) ||
      !shouldSearchAddress(query)
    ) {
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
      fetch("/api/admin/delivery/autocomplete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: query, citySlug }),
        signal: controller.signal,
      })
        .then(async (res) => {
          const data = await res.json();
          if (current !== seq.current) return;
          if (!res.ok) {
            setError(t.studio.addressError);
            setSuggestions([]);
            return;
          }
          setSuggestions(data.suggestions || []);
        })
        .catch((fetchError: unknown) => {
          if (fetchError instanceof DOMException && fetchError.name === "AbortError") {
            return;
          }
          if (current === seq.current) setError(t.studio.addressError);
        })
        .finally(() => {
          if (current === seq.current) setLoading(false);
        });
    }, AUTOCOMPLETE_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [text, citySlug, quote?.display, kept, savedAddress, t.studio.addressError]);

  async function choose(refId: string, display: string) {
    skipSearch.current = true;
    abortRef.current?.abort();
    setText(display);
    setSuggestions([]);
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ citySlug, refId, subtotalVnd: subtotal }),
      });
      const data = await res.json();
      if (!res.ok || !data?.token) {
        setQuote(null);
        setKept(false);
        setError(
          data?.error === "city_mismatch"
            ? t.studio.cityMismatch
            : t.studio.addressError,
        );
        return;
      }
      const next = {
        token: data.token as string,
        display: (data.display as string) || display,
        distanceMeters: Number(data.distanceMeters) || 0,
        feeVnd: Number(data.feeVnd) || 0,
      };
      setQuote(next);
      setKept(false);
      setText(next.display);
    } catch {
      setQuote(null);
      setKept(false);
      setError(t.studio.addressError);
    } finally {
      setLoading(false);
    }
  }

  const shownFee = quote ? quote.feeVnd : kept ? initialFee ?? 0 : null;
  const shownDistance = quote
    ? quote.distanceMeters
    : kept
      ? initialDistanceMeters ?? null
      : null;
  const addressValue = quote?.display || (kept ? savedAddress : "");

  return (
    <div className="studio-address-search">
      <label className="admin-field">
        <span>{t.studio.address}</span>
        <input
          value={text}
          onChange={(event) => {
            skipSearch.current = false;
            lastQuery.current = "";
            setQuote(null);
            setKept(false);
            setSuggestions([]);
            setError("");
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
          placeholder={t.studio.addressSearch}
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
        />
      </label>
      {keepSavedAddress && kept ? (
        <p className="studio-address-hint">{t.studio.addressKeepHint}</p>
      ) : null}
      {loading ? <p className="studio-address-hint">{t.studio.addressLoading}</p> : null}
      {error ? <p className="studio-form-error">{error}</p> : null}
      {!loading &&
      shouldSearchAddress(text) &&
      !quote &&
      !kept &&
      suggestions.length === 0 &&
      !error ? (
        <p className="studio-address-hint">{t.studio.addressEmpty}</p>
      ) : null}
      {suggestions.length > 0 ? (
        <ul id={listId} role="listbox" className="studio-address-list">
          {suggestions.map((item, index) => (
            <li key={item.refId}>
              <button
                type="button"
                role="option"
                aria-selected={index === active}
                onClick={() => void choose(item.refId, item.display)}
              >
                {item.display}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {shownFee != null ? (
        <p className="studio-address-fee">
          <strong>
            {shownFee === 0
              ? t.studio.freeFee
              : `${money(shownFee, locale)}đ`}
          </strong>
          {shownDistance != null ? (
            <span>
              {" · "}
              {t.studio.distanceNote.replace(
                "{km}",
                (shownDistance / 1000).toFixed(1),
              )}
            </span>
          ) : null}
        </p>
      ) : (
        <p className="studio-address-hint">{t.studio.quotePending}</p>
      )}
      <p className="studio-address-hint">{t.studio.feeAutoHint}</p>
      <input type="hidden" name="address" value={addressValue} />
      <input type="hidden" name="deliveryQuoteToken" value={quote?.token || ""} />
      <input
        type="hidden"
        name="deliveryFee"
        value={shownFee == null ? "" : String(shownFee)}
      />
    </div>
  );
}
