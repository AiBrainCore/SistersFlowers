"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { Locale } from "@/i18n/config";
import { isLocale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { useLocation } from "@/context/location-context";
import { ivoryGuide } from "@/features/ivory/guidance";
import type { IvoryQuickReply } from "@/features/ivory/types";
import { canonicalProductUrl, purchaseCopy, type IvoryPurchase } from "@/features/ivory/purchase";
import { matchVisiblePhoto } from "@/features/ivory/photo-match";
import { webMessageAttempt, type PendingWebMessage } from "@/features/ivory/web-idempotency";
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
  purchase?: IvoryPurchase;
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
  chooseLabel,
  onChoose,
}: {
  payload: IvoryPayload;
  unavailableFallback: string;
  chooseLabel: string;
  onChoose?: (card: IvoryCard) => void;
}) {
  const cards = [...(payload.exact || []), ...(payload.alternatives || [])];
  if (!cards.length && !payload.intro) return null;
  return (
    <div className="mt-2 space-y-2">
      {payload.intro ? <p>{payload.intro}</p> : null}
      {(payload.exact || []).map((card) => (
        <Card
          key={card.href}
          card={card}
          label={payload.viewProductLabel || "View product"}
          unavailableFallback={unavailableFallback}
          chooseLabel={chooseLabel}
          onChoose={payload.purchase && payload.purchase.stage !== "size" ? undefined : onChoose}
        />
      ))}
      {payload.alternatives?.length ? (
        <p className="text-xs text-moss">{payload.alternativesIntro}</p>
      ) : null}
      {(payload.alternatives || []).map((card) => (
        <Card
          key={`alt-${card.href}`}
          card={card}
          label={payload.viewProductLabel || "View product"}
          unavailableFallback={unavailableFallback}
          chooseLabel={chooseLabel}
          onChoose={payload.purchase && payload.purchase.stage !== "size" ? undefined : onChoose}
        />
      ))}
      {!payload.purchase && payload.viewAllHref && safeHref(payload.viewAllHref) ? (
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
  chooseLabel,
  onChoose,
}: {
  card: IvoryCard;
  label: string;
  unavailableFallback: string;
  chooseLabel: string;
  onChoose?: (card: IvoryCard) => void;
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
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {onChoose ? <button type="button" onClick={() => onChoose(card)} className="inline-flex min-h-11 items-center rounded-full bg-citrus px-3 text-xs text-white">{chooseLabel}</button> : null}
            <a href={href} className="inline-flex min-h-11 items-center text-xs text-forest underline">{label}</a>
          </div>
        )}
      </div>
    </div>
  );
}

export function MessageBody({
  body,
  viewLabel,
  viewInfoLabel = "View details",
}: {
  body: string;
  viewLabel: string;
  viewInfoLabel?: string;
}) {
  const parts = body.split(
    /((?:https:\/\/sistersflowers\.vn)?\/(?:vi|en|ru|ko|zh)\/(?:shop(?:\/[a-z0-9-]+)?|delivery|contact|weddings|hotels|custom|workshops|about)(?:\?[^\s]*)?)/g,
  );
  return (
    <>
      {parts.map((part, index) => {
        const href = part.startsWith("https://sistersflowers.vn/")
          ? part.replace("https://sistersflowers.vn", "")
          : part;
        if (/^\/(?:vi|en|ru|ko|zh)\//.test(href) && safeHref(href)) {
          return (
            <a
              key={`${href}-${index}`}
              href={href}
              className="mt-1 inline-flex min-h-11 items-center rounded-full border border-forest/15 px-3 text-xs text-forest underline"
            >
              {/\/shop\/[a-z0-9-]+/.test(href) ? viewLabel : viewInfoLabel}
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
  const pc = purchaseCopy[locale];
  const { activeCity } = useLocation();
  const city = activeCity.slug === "dalat" ? "dalat" : "danang";
  const [messages, setMessages] = useState<IvoryMessage[]>([]);
  const [status, setStatus] = useState("bot");
  const [needsCity, setNeedsCity] = useState(false);
  const [pickingCity, setPickingCity] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const sendingRef = useRef(false);
  const pendingMessageRef=useRef<PendingWebMessage|null>(null);
  const statusRef = useRef("bot");
  const threadKey = `${locale}:${city}`;
  const threadScopeRef = useRef(threadKey);
  const loadedScopeRef = useRef("");
  const threadVersionRef = useRef(0);
  const threadRequestRef = useRef<{ scope: string; version: number; allowDuringSend: boolean; promise: Promise<void> } | null>(null);

  function loadThread(force = false): Promise<void> {
    if (!force && sendingRef.current) return Promise.resolve();
    const existing = threadRequestRef.current;
    if (existing?.scope === threadKey && existing.version === threadVersionRef.current) {
      if (force) existing.allowDuringSend = true;
      return existing.promise;
    }
    const request = { scope: threadKey, version: threadVersionRef.current, allowDuringSend: force, promise: Promise.resolve() };
    request.promise = (async () => {
      try {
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
        if (threadScopeRef.current !== threadKey || request.version !== threadVersionRef.current ||
            (!request.allowDuringSend && sendingRef.current)) return;
        loadedScopeRef.current = threadKey;
        statusRef.current = data.status || "bot";
        setStatus(statusRef.current);
        setNeedsCity(Boolean(data.needsCity));
        setMessages(data.messages || []);
      } catch {
        // A transient background refresh must not erase an open conversation.
      } finally {
        if (threadRequestRef.current === request) threadRequestRef.current = null;
      }
    })();
    threadRequestRef.current = request;
    return request.promise;
  }

  useEffect(() => {
    threadScopeRef.current = threadKey;
    loadedScopeRef.current = "";
    const pending = window.sessionStorage.getItem(SWITCH_KEY);
    if (pending?.endsWith(`->${locale}`)) {
      window.sessionStorage.removeItem(SWITCH_KEY);
    }
    const initialLoad = window.setTimeout(() => { void loadThread(); }, 0);
    let ticks = 0;
    const timer = window.setInterval(() => {
      // Staff chat stays live. While Ivory is handling the conversation, avoid
      // overlapping thread reads and polling the full history every four seconds.
      ticks += 1;
      if (statusRef.current !== "bot" || ticks % 3 === 0) void loadThread();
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
  }, [locale, city, threadKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);

  async function send(handoffCity?: "danang" | "dalat", choice?: string, photo=false) {
    if (sendingRef.current) return;
    const body = (choice ?? text).trim();
    if (!handoffCity && !body && !photo) return;
    sendingRef.current = true;
    setBusy(true);
    setError("");
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      // Ensure the first GET sets the visitor cookie before the first POST.
      if (loadedScopeRef.current !== threadKey) await loadThread(true);
      // Never post before successful visitor-cookie initialization. Include the
      // selected page/photo context in the retry signature without transmitting any file.
      if(loadedScopeRef.current!==threadKey){setError(t.error);return}
      // Pass only an actual current product reference, never arbitrary page or checkout query data.
      const pageRef=canonicalProductUrl(window.location.pathname+window.location.search);
      const pageParams=new URLSearchParams();
      if(pageRef?.city)pageParams.set("city",pageRef.city);
      if(pageRef?.size)pageParams.set("size",pageRef.size);
      const pageQuery=pageParams.toString();
      const pageProduct=pageRef?.slug?`/${locale}/shop/${pageRef.slug}${pageQuery?"?"+pageQuery:""}`:undefined;
      const signature=[threadKey,body,String(photo),pageProduct||""].join("\n");
      const attempt=handoffCity?null:webMessageAttempt(pendingMessageRef.current,signature,()=>crypto.randomUUID());
      if(attempt)pendingMessageRef.current=attempt;
      const controller=new AbortController();
      timer=setTimeout(()=>controller.abort(),25000);
      // A poll started before this POST must not overwrite its newer response.
      threadVersionRef.current += 1;
      const response = await fetch("/api/ivory/message", {
        method: "POST",
        signal:controller.signal,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: body,
          locale,
          city: handoffCity || city,
          handoff: Boolean(handoffCity),
          photo,
          messageId:attempt?.id,
          pageProduct,
        }),
      });
      if (!response.ok) {
        setError(t.error);
        return;
      }
      const data = (await response.json()) as {
        switchLocale?: string | null;
        status?: string;
        needsCity?: boolean;
        webMessages?: IvoryMessage[];
      };
      if(attempt&&pendingMessageRef.current?.id===attempt.id)pendingMessageRef.current=null;
      if (threadScopeRef.current !== threadKey) return;
      if(!photo && choice===undefined) setText("");
      if (
        data.switchLocale &&
        isLocale(data.switchLocale) &&
        switchSiteLocale(data.switchLocale, locale)
      ) {
        return;
      }
      setPickingCity(false);
      const webMessages = data.webMessages;
      if (Array.isArray(webMessages) && webMessages.length) {
        statusRef.current = data.status || "bot";
        setStatus(statusRef.current);
        setNeedsCity(Boolean(data.needsCity));
        setMessages(previous => {
          const merged = new Map(previous.map(message => [message.id, message]));
          for (const message of webMessages) merged.set(message.id, message);
          return [...merged.values()].sort((a,b) => a.createdAt.localeCompare(b.createdAt)).slice(-80);
        });
      } else {
        await loadThread(true);
      }
    } catch {
      setError(t.error);
    } finally {
      if(timer)clearTimeout(timer);
      sendingRef.current = false;
      setBusy(false);
      window.setTimeout(() => {
        inputRef.current?.focus({ preventScroll: true });
      }, 0);
    }
  }

  async function identifyPhoto(file: File) {
    if(busy||photoBusy||sendingRef.current)return;
    setPhotoBusy(true);
    try{
      const recent=[...messages].reverse().find(m=>m.role==="assistant"&&m.payload?.kind==="catalog")?.payload;
      const candidates=[...(recent?.exact||[]),...(recent?.alternatives||[])];
      const href=await matchVisiblePhoto(file,candidates).catch(()=>undefined);
      // The image is never sent; communicate only an exact matched catalogue link or an honest unmatched marker.
      await send(undefined,href||"",!href);
    }finally{setPhotoBusy(false)}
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
                  <ProductCards payload={message.payload} unavailableFallback={t.unavailable}
                    chooseLabel={message.payload.purchase ? pc.chooseSize : pc.choose}
                    onChoose={status==="bot"&&!busy&&!photoBusy ? card=>void send(undefined,new URL(card.href,"https://sistersflowers.vn").href) : undefined}/>
                ) : (
                  <MessageBody body={message.body} viewLabel={t.viewProduct} viewInfoLabel={({vi:"Xem chi tiết",en:"View details",ru:"Подробнее",ko:"자세히 보기",zh:"查看详情"} as const)[locale]} />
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
        {busy ? <p role="status" className="text-xs text-moss">{({vi:"Ivory đang chuẩn bị câu trả lời…",en:"Ivory is preparing your reply…",ru:"Ivory готовит ответ…",ko:"Ivory가 답변을 준비 중이에요…",zh:"Ivory 正在准备回复…"} as const)[locale]}</p> : null}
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
        {status==="bot" ? <div className="mb-2 flex items-center gap-2">
          <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={event=>{const file=event.target.files?.[0];event.currentTarget.value="";if(file)void identifyPhoto(file)}} />
          <button type="button" title={pc.photoInfo} aria-label={pc.photoLabel} disabled={busy||photoBusy} onClick={()=>photoInputRef.current?.click()} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-forest/20 bg-white px-3 text-xs text-forest disabled:opacity-50">
            <span aria-hidden="true">▧</span>{photoBusy?pc.photoBusy:pc.photoLabel}</button>
          <p className="text-[11px] leading-4 text-moss">{pc.photoInfo}</p>
        </div>:null}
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
            disabled={busy||photoBusy}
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
            disabled={busy || photoBusy || !text.trim()}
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
