"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useLocation } from "@/context/location-context";

type IvoryCard = {
  slug: string;
  sku: string;
  name: string;
  priceLabel: string;
  imageUrl: string;
  href: string;
  ratingLabel?: string;
};

type IvoryPayload = {
  kind?: string;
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

function ProductCards({ payload }: { payload: IvoryPayload }) {
  const cards = [...(payload.exact || []), ...(payload.alternatives || [])];
  if (!cards.length) return null;
  return (
    <div className="mt-2 space-y-2">
      {payload.intro ? <p>{payload.intro}</p> : null}
      {(payload.exact || []).map((card) => (
        <Card key={card.slug} card={card} label={payload.viewProductLabel || "View product"} />
      ))}
      {payload.alternatives?.length ? (
        <p className="text-xs text-moss">{payload.alternativesIntro}</p>
      ) : null}
      {(payload.alternatives || []).map((card) => (
        <Card key={`alt-${card.slug}`} card={card} label={payload.viewProductLabel || "View product"} />
      ))}
      {payload.viewAllHref && safeHref(payload.viewAllHref) ? (
        <a href={payload.viewAllHref} className="inline-flex min-h-11 items-center text-sm text-citrus underline">
          {payload.viewAllLabel || "View all flowers"}
        </a>
      ) : null}
    </div>
  );
}

function Card({ card, label }: { card: IvoryCard; label: string }) {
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
        <p className="text-sm text-citrus">{card.priceLabel}</p>
        {card.sku ? <p className="text-[11px] text-moss">{card.sku}</p> : null}
        {card.ratingLabel ? <p className="text-[11px] text-moss">{card.ratingLabel}</p> : null}
        <a href={href} className="mt-1 inline-flex min-h-11 items-center text-xs text-forest underline">
          {label}
        </a>
      </div>
    </div>
  );
}

export function MessageBody({ body }: { body: string }) {
  const parts = body.split(/((?:https:\/\/sistersflowers\.vn)?\/(?:vi|en|ru|ko|zh)\/shop\/[a-z0-9-]+)/g);
  return (
    <>
      {parts.map((part, index) => {
        const href = part.startsWith("https://sistersflowers.vn/")
          ? part.replace("https://sistersflowers.vn", "")
          : part;
        if (/^\/(?:vi|en|ru|ko|zh)\/shop\/[a-z0-9-]+$/.test(href)) {
          return (
            <a key={`${href}-${index}`} href={href} className="underline">
              {href}
            </a>
          );
        }
        return <span key={`${part}-${index}`}>{part}</span>;
      })}
    </>
  );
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
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  async function loadThread() {
    const response = await fetch(
      `/api/ivory/thread?locale=${encodeURIComponent(locale)}&city=${city}`,
      { cache: "no-store" },
    );
    if (!response.ok) return;
    const data = (await response.json()) as {
      status?: string;
      messages?: IvoryMessage[];
    };
    setStatus(data.status || "bot");
    setMessages(data.messages || []);
  }

  useEffect(() => {
    void loadThread();
    const timer = window.setInterval(() => {
      void loadThread();
    }, 4000);
    return () => window.clearInterval(timer);
    // City and locale identify the open thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, city]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send(handoff = false) {
    const body = text.trim();
    if (!handoff && !body) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/ivory/message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: body,
          locale,
          city,
          handoff,
        }),
      });
      if (!response.ok) {
        setError(t.error);
        return;
      }
      setText("");
      await loadThread();
    } catch {
      setError(t.error);
    } finally {
      setBusy(false);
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
          <p className="text-sm leading-6 text-moss">{t.empty}</p>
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
                  <ProductCards payload={message.payload} />
                ) : (
                  <MessageBody body={message.body} />
                )}
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      <div className="border-t border-forest/10 px-4 py-3">
        {status === "waiting_staff" || status === "staff" ? (
          <p className="mb-2 text-xs leading-5 text-moss">{t.waiting}</p>
        ) : (
          <button
            type="button"
            onClick={() => void send(true)}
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
            void send(false);
          }}
        >
          <label className="sr-only" htmlFor="ivory-message">
            {t.placeholder}
          </label>
          <textarea
            id="ivory-message"
            value={text}
            onChange={(event) => setText(event.target.value)}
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
