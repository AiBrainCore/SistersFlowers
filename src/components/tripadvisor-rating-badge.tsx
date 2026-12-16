"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type { Locale } from "@/i18n/config";
import {
  TRIPADVISOR_ATTRACTION_URL,
  TRIPADVISOR_QR_SRC,
  TRIPADVISOR_WIDGET_UNIQ,
  isTripAdvisorSfListingUrl,
  rewriteTripAdvisorWidgetLinks,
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
  /** CTA to open the Sisters Flowers TripAdvisor listing. */
  openLabel: string;
  /** QR sign copy (“Review us on TripAdvisor”). */
  qrCaption: string;
  /** Alt text for the QR image. */
  qrAlt: string;
};

/**
 * TripAdvisor “Your Rating” badge + orange scan QR for the SF listing.
 *
 * TripAdvisor registers inject on `window.onload` via `taAddValidator`.
 * Late script insert misses that event — call `taValidate()` after load,
 * then keep rewriting logo links (MutationObserver + click capture) because
 * their secondary widget JS may restore tripadvisor.com home.
 */
export function TripAdvisorRatingBadge({
  locale,
  label,
  caption,
  openLabel,
  qrCaption,
  qrAlt,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const containerId = `TA_cdsratingsonlynarrow${TRIPADVISOR_WIDGET_UNIQ}`;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const finalize = () => {
      rewriteTripAdvisorWidgetLinks(host);
    };

    const observer = new MutationObserver(() => {
      finalize();
    });
    observer.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["href", "onclick"],
    });

    const onClickCapture = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor || !host.contains(anchor)) return;
      const href = anchor.getAttribute("href") || "";
      if (!/tripadvisor\.com/i.test(href)) return;
      if (isTripAdvisorSfListingUrl(href) && /^https:/i.test(href)) return;
      event.preventDefault();
      event.stopPropagation();
      window.open(TRIPADVISOR_ATTRACTION_URL, "_blank", "noopener,noreferrer");
    };
    host.addEventListener("click", onClickCapture, true);

    const script = document.createElement("script");
    script.async = true;
    script.src = tripAdvisorWidgetEmbedSrc(locale);
    script.dataset.loadtrk = "";
    script.onload = () => {
      script.dataset.loadtrk = "true";
      const w = window as TaWindow;
      if (typeof w.taValidate === "function") {
        try {
          w.taValidate();
        } catch {
          // TripAdvisor inject can throw if the DOM node was remounted mid-load.
        }
      }
      finalize();
      window.setTimeout(finalize, 50);
      window.setTimeout(finalize, 400);
      window.setTimeout(finalize, 1500);
    };
    host.appendChild(script);

    return () => {
      observer.disconnect();
      host.removeEventListener("click", onClickCapture, true);
      script.remove();
    };
  }, [locale]);

  return (
    <aside
      className="grid w-full grid-cols-1 items-center gap-4 rounded-2xl border border-citrus/15 bg-white/70 p-4 shadow-[0_10px_28px_rgba(44,41,38,0.06)] sm:grid-cols-3 sm:gap-5 sm:p-5"
      aria-label={label}
    >
      {/* Left — copy + CTA (self-center so the block shares the QR midline) */}
      <div className="flex min-w-0 flex-col justify-center justify-self-center self-center text-center sm:justify-self-start sm:text-left">
        <p className="text-[11px] tracking-[0.2em] text-citrus uppercase">
          TripAdvisor
        </p>
        <p className="mt-1 text-sm text-moss">{caption}</p>
        <a
          href={TRIPADVISOR_ATTRACTION_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-full bg-citrus px-4 text-center text-[11px] tracking-[0.08em] text-ivory uppercase transition hover:bg-citrus/90 sm:text-xs sm:tracking-[0.1em]"
        >
          {openLabel}
        </a>
      </div>

      {/* Center — orange scan QR */}
      <a
        href={TRIPADVISOR_ATTRACTION_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-[104px] shrink-0 flex-col items-center gap-1.5 justify-self-center self-center rounded-[1.15rem] bg-citrus px-2 pb-2.5 pt-2 text-center text-ivory shadow-[0_10px_24px_rgba(176,84,44,0.28)] transition hover:bg-citrus/90"
      >
        <span className="rounded-md bg-white p-1.5">
          <Image
            src={TRIPADVISOR_QR_SRC}
            alt={qrAlt}
            width={80}
            height={80}
            className="h-20 w-20"
            unoptimized
          />
        </span>
        <span className="px-0.5 text-[10px] leading-snug font-semibold tracking-[0.02em]">
          {qrCaption}
        </span>
      </a>

      {/* Right — rating badge. No min-height: that reserved empty space below
          the injected widget and made the badge look optically high. */}
      <div
        ref={hostRef}
        className="flex w-[160px] shrink-0 items-center justify-center justify-self-center self-center sm:justify-self-end [&_a]:pointer-events-auto [&_img]:max-w-full"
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
