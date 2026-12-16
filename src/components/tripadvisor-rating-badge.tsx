"use client";

import { useEffect, useRef } from "react";
import type { Locale } from "@/i18n/config";
import {
  TRIPADVISOR_ATTRACTION_URL,
  TRIPADVISOR_WIDGET_UNIQ,
  tripAdvisorWidgetEmbedSrc,
} from "@/lib/tripadvisor";

type Props = {
  locale: Locale;
  /** Accessible name for the embed region. */
  label: string;
  /** Short line above the badge (e.g. “Da Nang on TripAdvisor”). */
  caption: string;
};

/**
 * TripAdvisor “Your Rating” narrow badge.
 * Parent should pass `key={locale}` (or remount on locale change) so chrome
 * like “reviews” matches the active storefront language.
 */
export function TripAdvisorRatingBadge({ locale, label, caption }: Props) {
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
    };
    host.appendChild(script);

    return () => {
      script.remove();
    };
  }, [locale]);

  return (
    <aside
      className="flex flex-col items-start gap-3 sm:items-center"
      aria-label={label}
    >
      <p className="text-sm text-moss">{caption}</p>
      <div
        ref={hostRef}
        className="min-h-[88px] w-[160px] shrink-0 [&_img]:max-w-full"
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
