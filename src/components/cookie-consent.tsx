"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { COOKIE_COPY } from "@/lib/cookie-consent-copy";
import {
  browserConsent, saveConsent, CONSENT_EVENT, CONSENT_PREFERENCES_EVENT,
  OPTIONAL_DENIED, type ConsentChoices,
} from "@/lib/cookie-consent";

export function CookiePreferencesButton({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <button type="button" className={className ?? "min-h-10 text-sm text-forest/80 hover:text-citrus underline underline-offset-4"}
      onClick={() => window.dispatchEvent(new Event(CONSENT_PREFERENCES_EVENT))}>
      {COOKIE_COPY[locale].change}
    </button>
  );
}

export function CookieConsent({ locale, standalone = false }: { locale: Locale; standalone?: boolean }) {
  const t = COOKIE_COPY[locale];
  const [ready, setReady] = useState(false);
  const [decided, setDecided] = useState(false);
  const [settings, setSettings] = useState(false);
  const [draft, setDraft] = useState<ConsentChoices>(OPTIONAL_DENIED);
  const modal = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const introId = useId();

  useEffect(() => {
    const refresh = () => setDecided(Boolean(browserConsent()));
    const open = () => {
      const receipt = browserConsent();
      setDraft(receipt ? { analytics: receipt.analytics, advertising: receipt.advertising } : OPTIONAL_DENIED);
      setSettings(true);
    };
    refresh();
    setReady(true);
    window.addEventListener(CONSENT_EVENT, refresh);
    window.addEventListener(CONSENT_PREFERENCES_EVENT, open);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener(CONSENT_EVENT, refresh);
      window.removeEventListener(CONSENT_PREFERENCES_EVENT, open);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    const dialog = modal.current;
    if (!dialog) return;
    if (settings && !dialog.open) dialog.showModal();
    if (!settings && dialog.open) dialog.close();
  }, [settings]);

  function open() {
    const receipt = browserConsent();
    setDraft(receipt ? { analytics: receipt.analytics, advertising: receipt.advertising } : OPTIONAL_DENIED);
    setSettings(true);
  }
  function finish(choices: ConsentChoices) {
    // If browser cookie storage is disabled, no trackers are enabled.
    saveConsent(choices);
    setDecided(true);
    setSettings(false);
  }
  const solid = "min-h-11 rounded-xl bg-[#a54f2c] px-4 py-2.5 text-sm font-semibold leading-5 text-white hover:bg-[#874022] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a54f2c]";
  const outline = "min-h-11 rounded-xl border border-[#a54f2c] px-4 py-2.5 text-sm font-semibold leading-5 text-[#873c22] hover:bg-[#f7e4d9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a54f2c]";
  const link = "text-sm font-medium text-[#873c22] underline underline-offset-2 focus-visible:outline-2";
  return (
    <>
      {ready && !decided && !settings && (
        <aside data-nosnippet aria-labelledby={headingId}
          className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-[110] mx-auto max-w-6xl rounded-2xl border border-forest/15 bg-[#fff5ed] p-4 shadow-[0_8px_36px_rgba(48,24,12,.22)] sm:inset-x-6 sm:p-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
            <div className="min-w-0">
              <h2 id={headingId} className="serif text-xl font-semibold leading-6 text-forest">{t.title}</h2>
              <p className="mt-1 max-w-xl text-sm leading-5 text-forest/90">{t.intro}</p>
              <Link href={`/${locale}/cookie-policy`} className={link}>{t.policy}</Link>
            </div>
            <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-3">
              <button type="button" className={solid} onClick={() => finish(OPTIONAL_DENIED)}>{t.reject}</button>
              <button type="button" className={outline} onClick={open}>{t.preferences}</button>
              <button type="button" className={solid} onClick={() => finish({analytics:true,advertising:true})}>{t.accept}</button>
            </div>
          </div>
        </aside>
      )}
      <dialog ref={modal} onCancel={() => setSettings(false)} onClose={() => setSettings(false)}
        aria-labelledby={headingId+"-settings"} aria-describedby={introId}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-md overflow-y-auto rounded-2xl border border-forest/15 bg-[#fff5ed] p-5 text-forest shadow-2xl backdrop:bg-black/40 sm:p-6" data-nosnippet>
        <div className="flex items-start justify-between gap-3">
          <h2 id={headingId+"-settings"} className="serif text-2xl font-semibold leading-7">{t.settingsTitle}</h2>
          <button type="button" aria-label={t.close} className="h-11 w-11 shrink-0 rounded-lg text-2xl hover:bg-forest/5" onClick={() => setSettings(false)}>×</button>
        </div>
        <p id={introId} className="text-sm leading-5 text-moss">{t.settingsIntro}</p>
        <div className="mt-4 divide-y divide-forest/10 border-y border-forest/10">
          <div className="flex min-h-12 items-center justify-between gap-3 py-2.5">
            <span className="font-medium">{t.essential}</span>
            <span className="text-sm text-moss">{t.always}</span>
          </div>
          {(["analytics","advertising"] as const).map((key) => (
            <label key={key} className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-2.5">
              <span><span className="block font-medium">{t[key]}</span>
                <span className="block text-sm leading-5 text-moss">{key==="analytics"?t.analyticsShort:t.advertisingShort}</span></span>
              <input type="checkbox" role="switch" checked={draft[key]}
                onChange={(event) => setDraft((previous) => ({...previous,[key]:event.target.checked}))}
                className="peer sr-only" />
              <span aria-hidden="true" className="relative h-7 w-12 shrink-0 rounded-full bg-stone-400 transition-colors after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[#a54f2c] peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#a54f2c]" />
            </label>
          ))}
        </div>
        {decided && <p className="mt-3 text-xs leading-5 text-moss">{t.reloadNote}</p>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <button type="button" className={solid} onClick={() => finish(OPTIONAL_DENIED)}>{t.reject}</button>
          <button type="button" className={solid} onClick={() => finish(draft)}>{t.save}</button>
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          <Link className={link} href={`/${locale}/cookie-policy`} onClick={() => setSettings(false)}>{t.policy}</Link>
          <Link className={link} href={`/${locale}/privacy`} onClick={() => setSettings(false)}>{t.privacy}</Link>
        </div>
      </dialog>
      {standalone && ready && <div className="flex justify-center py-2" data-nosnippet><CookiePreferencesButton locale={locale}/></div>}
    </>
  );
}
