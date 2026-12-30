"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { Locale } from "@/i18n/config";
import { isLocale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useLocation } from "@/context/location-context";
import { ivoryGuide } from "@/features/ivory/guidance";
import type { IvoryQuickReply } from "@/features/ivory/types";
import { localeHref, switchStorefrontLocale } from "@/lib/locale-switch";

const OPEN_KEY = "sf_ivory_open";
const SWITCH_KEY = "sf_ivory_locale_switch";

type IvoryCard = {
  slug: string;
  sku: string;
  name: string;
  priceLabel: string;
  imageUrl: string;
  href: string;
  ratingLabel?: string;
  unavailable?: boolean;
  unavailableLabel?: string;
};

type IvoryPayload = {
  kind?: string;
  prompt?: string;
  options?: IvoryQuickReply[];
  intro?: string;
  exact?: IvoryCard[];
  alternativesIntro?: string;
  alternatives?: IvoryCard[];
  viewAllHref?: string;
  viewAllLabel?: string;
  viewProductLabel?: string;
};

type IvoryMessage = {
  id: string;
  role: string;
  body: string;
  payload?: IvoryPayload | null;
  createdAt: string;
};

function safeHref(href: string) {
  return /^\/(vi|en|ru|ko|zh)\/(shop|delivery|contact|weddings|hotels|custom|workshops|about)(\/|\?|$)/.test(href)
    ? href
    : "";
}

function ProductCards({
  payload,
  unavailableFallback,
}: {
  payload: IvoryPayload;
  unavailableFallback: string;
}) {
  const cards = [...(payload.exact || []), ...(payload.alternatives || [])];
  if (!cards.length && !payload.intro) return null;
  return (
    <div className="mt-2 space-y-2">
      {payload.intro ? <p>{payload.intro}</p> : null}
      {(payload.exact || []).map((card) => (
        <Card
          key={card.slug}
          card={card}
          label={payload.viewProductLabel || "View product"}
          unavailableFallback={unavailableFallback}
        />
      ))}
      {payload.alternatives?.length ? (
        <p className="text-xs text-moss">{payload.alternativesIntro}</p>
      ) : null}
      {(payload.alternatives || []).map((card) => (
        <Card
          key={`alt-${card.slug}`}
          card={card}
          label={payload.viewProductLabel || "View product"}
          unavailableFallback={unavailableFallback}
        />
      ))}
      {payload.viewAllHref && safeHref(payload.viewAllHref) ? (
        <a href={payload.viewAllHref} className="inline-flex min-h-11 items-center text-sm text-citrus underline">
          {payload.viewAllLabel || "View all flowers"}
        </a>
      ) : null}
    </div>
  );
}

function Card({
  card,
  label,
  unavailableFallback,
}: {
  card: IvoryCard;
  label: string;
  unavailableFallback: string;
}) {
  const href = safeHref(card.href);
  if (!href) return null;
  return (
    <div className="flex gap-2 rounded-2xl border border-forest/10 bg-white p-2">
      {card.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.imageUrl} alt="" className="h-16 w-16 rounded-xl object-cover" />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-forest">{card.name}</p>
        {card.priceLabel ? <p className="text-sm text-citrus">{card.priceLabel}</p> : null}
        {card.sku ? <p className="text-[11px] text-moss">{card.sku}</p> : null}
        {card.ratingLabel ? <p className="text-[11px] text-moss">{card.ratingLabel}</p> : null}
        {card.unavailable ? (
          <p className="mt-1 text-xs text-forest">{card.unavailableLabel || unavailableFallback}</p>
        ) : (
          <a href={href} className="mt-1 inline-flex min-h-11 items-center text-xs text-forest underline">
            {label}
          </a>
        )}
      </div>
    </div>
  );
}

export function MessageBody({
  body,
  viewLabel,
}: {
  body: string;
  viewLabel: string;
}) {
  const parts = body.split(
    /((?:https:\/\/sistersflowers\.vn)?\/(?:vi|en|ru|ko|zh)\/shop\/[a-z0-9-]+(?:\?[^\s]*)?)/g,
  );
  return (
    <>
      {parts.map((part, index) => {
        const href = part.startsWith("https://sistersflowers.vn/")
          ? part.replace("https://sistersflowers.vn", "")
          : part;
        if (/^\/(?:vi|en|ru|ko|zh)\/shop\/[a-z0-9-]+(?:\?[^\s]*)?$/.test(href) && safeHref(href)) {
          return (
            <a
              key={`${href}-${index}`}
              href={href}
              className="mt-1 inline-flex min-h-11 items-center rounded-full border border-forest/15 px-3 text-xs text-forest underline"
            >
              {viewLabel}
            </a>
          );
        }
        return <span key={`${part}-${index}`}>{part}</span>;
      })}
    </>
  );
}

function switchSiteLocale(nextLocale: Locale, currentLocale: Locale) {
  if (nextLocale === currentLocale) {
    window.sessionStorage.removeItem(SWITCH_KEY);
    return false;
  }
  const pending = window.sessionStorage.getItem(SWITCH_KEY);
  if (pending === `${currentLocale}->${nextLocale}`) {
    window.sessionStorage.removeItem(SWITCH_KEY);
    return false;
  }
  window.sessionStorage.setItem(OPEN_KEY, "1");
  window.sessionStorage.setItem(SWITCH_KEY, `${currentLocale}->${nextLocale}`);
  const href = localeHref(
    window.location.pathname,
    nextLocale,
    window.location.search,
  );
  switchStorefrontLocale(nextLocale, href);
  return true;
}

export function IvoryChat({
  locale,
  dictionary,
  onClose,
}: {
  locale: Locale;
  dictionary: Dictionary;
  onClose?: () => void;
}) {
  const t = dictionary.ivory;
  const { activeCity } = useLocation();
  const city = activeCity.slug === "dalat" ? "dalat" : "danang";
  const [messages, setMessages] = useState<IvoryMessage[]>([]);
  const [status, setStatus] = useState("bot");
  const [needsCity, setNeedsCity] = useState(false);
  const [pickingCity, setPickingCity] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);

  async function loadThread() {
    const response = await fetch(
      `/api/ivory/thread?locale=${encodeURIComponent(locale)}&city=${city}`,
      { cache: "no-store" },
    );
    if (!response.ok) return;
    const data = (await response.json()) as {
      status?: string;
      needsCity?: boolean;
      messages?: IvoryMessage[];
    };
    setStatus(data.status || "bot");
    setNeedsCity(Boolean(data.needsCity));
    setMessages(data.messages || []);
  }

  useEffect(() => {
    const pending = window.sessionStorage.getItem(SWITCH_KEY);
    if (pending?.endsWith(`->${locale}`)) {
      window.sessionStorage.removeItem(SWITCH_KEY);
    }
    const initialLoad = window.setTimeout(() => { void loadThread(); }, 0);
    const timer = window.setInterval(() => {
      void loadThread();
    }, 4000);
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 30);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(timer);
      window.clearTimeout(focusTimer);
    };
    // City and locale identify the open thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, city]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send(handoffCity?: "danang" | "dalat", choice?: string) {
    if (busy) return;
    const body = (choice ?? text).trim();
    if (!handoffCity && !body) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ivory/message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: body,
          locale,
          city: handoffCity || city,
          handoff: Boolean(handoffCity),
        }),
      });
      if (!response.ok) {
        setError(t.error);
        return;
      }
      const data = (await response.json()) as { switchLocale?: string | null };
      setText("");
      if (
        data.switchLocale &&
        isLocale(data.switchLocale) &&
        switchSiteLocale(data.switchLocale, locale)
      ) {
        return;
      }
      setPickingCity(false);
      await loadThread();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
      window.setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
      }, 0);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div className="flex items-center gap-3 border-b border-forest/10 px-4 py-3">
        <Image
          src="/brand/mark-white.png"
          alt=""
          width={36}
          height={36}
          className="h-9 w-9 rounded-full bg-citrus object-contain p-1"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-forest">{t.name}</p>
          <p className="truncate text-xs text-moss">{t.role}</p>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center px-2 text-xs tracking-[0.14em] text-forest uppercase"
          >
            {t.close}
          </button>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="text-sm leading-6 text-moss">{ivoryGuide(locale).prompt}</p>
        ) : null}
        {messages.map((message) => {
          const mine = message.role === "customer";
          return (
            <div
              key={message.id}
              className={`flex ${mine ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-6 ${
                  mine
                    ? "bg-citrus text-white"
                    : "bg-cream text-forest"
                }`}
              >
                {message.payload?.kind === "catalog" ? (
                  <ProductCards payload={message.payload} unavailableFallback={t.unavailable} />
                ) : (
                  <MessageBody body={message.body} viewLabel={t.viewProduct} />
                )}
              </div>
            </div>
          );
        })}
        {status === "bot" && !needsCity && !pickingCity && (messages.length === 0 || messages.at(-1)?.payload?.kind === "guide") ? (
          <div className="flex flex-wrap gap-2">
            {(messages.length === 0 ? ivoryGuide(locale).options : messages.at(-1)?.payload?.options || []).map(option => (
              <button key={option.title} type="button" disabled={busy}
                onClick={() => void send(undefined, option.title)}
                className="inline-flex min-h-11 items-center rounded-full border border-forest/20 bg-white px-3 text-sm text-forest hover:border-citrus disabled:opacity-50">
                {option.title}
              </button>
            ))}
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      <div className="border-t border-forest/10 px-4 py-3">
        {status === "waiting_staff" || status === "staff" ? (
          <p className="mb-2 text-xs leading-5 text-moss">{t.waiting}</p>
        ) : pickingCity || needsCity ? (
          <div className="mb-2">
            <p className="mb-2 text-xs leading-5 text-moss">{t.chooseStudio}</p>
            <div className="flex flex-wrap gap-2">
              {(["danang", "dalat"] as const).map((studio) => (
                <button
                  key={studio}
                  type="button"
                  disabled={busy}
                  onClick={() => void send(studio)}
                  className={`inline-flex min-h-11 items-center rounded-full px-4 text-xs tracking-[0.12em] uppercase ${
                    studio === city
                      ? "bg-citrus text-white"
                      : "border border-forest/20 bg-white text-forest"
                  }`}
                >
                  {studio === "dalat" ? t.studioDalat : t.studioDanang}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setPickingCity(true)}
            disabled={busy}
            className="mb-2 inline-flex min-h-11 items-center text-xs tracking-[0.12em] text-citrus uppercase"
          >
            {t.handoff}
          </button>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <label className="sr-only" htmlFor="ivory-message">
            {t.placeholder}
          </label>
          <textarea
            ref={inputRef}
            id="ivory-message"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              if (composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) {
                return;
              }
              event.preventDefault();
              void send();
            }}
            rows={2}
            maxLength={1000}
            placeholder={t.placeholder}
            className="min-h-11 flex-1 resize-none rounded-2xl border border-forest/15 bg-white px-3 py-2 text-sm text-forest outline-none focus:border-citrus"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-citrus px-4 text-xs tracking-[0.14em] text-white uppercase disabled:opacity-50"
          >
            {t.send}
          </button>
        </form>
        {error ? <p className="mt-2 text-xs text-citrus">{error}</p> : null}
      </div>
    </div>
  );
}
