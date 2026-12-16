"use client";

import { useEffect, useRef } from "react";
import type { Locale } from "@/i18n/config";
import {
  TRIPADVISOR_ATTRACTION_URL,
  TRIPADVISOR_WIDGET_UNIQ,
  tripAdvisorWidgetEmbedSrc,
} from "@/lib/tripadvisor";

type TaWindow = Window & {
  taValidate?: () => void;
};

type Props = {
  locale: Locale;
  /** Accessible name for the embed region. */
  label: string;
  /** Short line above the badge (e.g. “Da Nang on TripAdvisor”). */
  caption: string;
  /** CTA to open the TripAdvisor listing. */
  openLabel: string;
};

/**
 * TripAdvisor “Your Rating” narrow badge.
 * Parent should pass `key={locale}` so chrome matches the active language.
 *
 * TripAdvisor registers inject on `window.onload` via `taAddValidator`.
 * Client navigations / late script insert miss that event — call `taValidate()`
 * after the embed script loads.
 */
export function TripAdvisorRatingBadge({
  locale,
  label,
  caption,
  openLabel,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const containerId = `TA_cdsratingsonlynarrow${TRIPADVISOR_WIDGET_UNIQ}`;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const script = document.createElement("script");
    script.async = true;
    script.src = tripAdvisorWidgetEmbedSrc(locale);
    script.dataset.loadtrk = "";
    script.onload = () => {
      script.dataset.loadtrk = "true";
      const w = window as TaWindow;
      // Page already loaded → onload hook will not fire again.
      if (typeof w.taValidate === "function") {
        try {
          w.taValidate();
        } catch {
          // TripAdvisor inject can throw if the DOM node was remounted mid-load.
        }
      }
    };
    host.appendChild(script);

    return () => {
      script.remove();
    };
  }, [locale]);

  return (
    <aside
      className="flex w-full max-w-md flex-col items-start gap-3 rounded-2xl border border-citrus/15 bg-white/70 p-4 shadow-[0_10px_28px_rgba(44,41,38,0.06)] sm:max-w-none sm:flex-row sm:items-center sm:justify-between sm:gap-5 sm:p-5"
      aria-label={label}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[11px] tracking-[0.2em] text-citrus uppercase">
          TripAdvisor
        </p>
        <p className="mt-1 text-sm text-moss">{caption}</p>
        <a
          href={TRIPADVISOR_ATTRACTION_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full border border-forest/25 bg-white px-4 text-center text-[11px] tracking-[0.08em] text-forest uppercase transition hover:border-citrus/50 sm:text-xs sm:tracking-[0.1em]"
        >
          {openLabel}
        </a>
      </div>
      <div
        ref={hostRef}
        className="min-h-[120px] w-[160px] shrink-0 self-center sm:self-auto [&_img]:max-w-full"
      >
        <div id={containerId} className="TA_cdsratingsonlynarrow">
          <ul className="TA_links">
            <li>
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={TRIPADVISOR_ATTRACTION_URL}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- TripAdvisor branding SVG from their CDN */}
                <img
                  src="https://www.tripadvisor.com/img/cdsi/img2/branding/v2/Tripadvisor_lockup_horizontal_secondary_registered-18034-2.svg"
                  alt="TripAdvisor"
                  width={160}
                  height={28}
                />
              </a>
            </li>
          </ul>
        </div>
      </div>
    </aside>
  );
}
