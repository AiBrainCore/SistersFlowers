"use client";

import Image from "next/image";
import { useRef, useState, useSyncExternalStore } from "react";
import type { Locale } from "@/i18n/config";
import {
  canPlayIvoryGreeting,
  ivoryGreetingControls,
  IVORY_GREETING_POSTER,
  IVORY_GREETING_VIDEO,
} from "@/features/ivory/welcome-motion";

type DataConnection = EventTarget & { saveData?: boolean };
function connection() {
  return (navigator as Navigator & { connection?: DataConnection }).connection;
}

const motionQuery = "(prefers-reduced-motion: reduce)";

function motionAllowed() {
  return canPlayIvoryGreeting({
    reduceMotion: window.matchMedia(motionQuery).matches,
    saveData: connection()?.saveData,
    visible: document.visibilityState === "visible",
  });
}

function subscribeMotion(notify: () => void) {
  const preference = window.matchMedia(motionQuery);
  const network = connection();
  preference.addEventListener("change", notify);
  network?.addEventListener("change", notify);
  document.addEventListener("visibilitychange", notify);
  return () => {
    preference.removeEventListener("change", notify);
    network?.removeEventListener("change", notify);
    document.removeEventListener("visibilitychange", notify);
  };
}

/**
 * The real original Ivory portrait is always present. Mount only in an
 * intentionally opened conversation or the dedicated Ivory catalog guide, so
 * the video never adds to normal shop, product or checkout page loading.
 */
export function IvoryWelcomePortrait({ locale, animate = true }: { locale: Locale; animate?: boolean }) {
  const allowMotion = useSyncExternalStore(subscribeMotion, motionAllowed, () => false);
  const [failed, setFailed] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const t = ivoryGreetingControls[locale];
  const hasVideo = animate && allowMotion && !failed;
  const isPlaying = hasVideo && playing && !userPaused;
  const controlLabel = isPlaying ? t.pause : t.play;

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      setUserPaused(false);
      void video.play().catch(() => setPlaying(false));
    } else {
      setUserPaused(true);
      video.pause();
    }
  }

  return (
    <div
      className="relative flex shrink-0 items-center justify-center overflow-hidden border-b border-[#eadbca] bg-[#faf0e6] py-1.5"
      data-testid="ivory-greeting"
    >
      <div className="relative h-20 w-[110px] overflow-hidden rounded-xl border border-citrus/25 bg-citrus/10 shadow-sm sm:h-24 sm:w-[132px]">
        <Image
          src={IVORY_GREETING_POSTER}
          alt=""
          width={288}
          height={210}
          unoptimized
          className="absolute inset-0 h-full w-full object-cover"
        />
        {hasVideo ? (
          <video
            ref={videoRef}
            src={IVORY_GREETING_VIDEO}
            poster={IVORY_GREETING_POSTER}
            width={288}
            height={210}
            autoPlay={!userPaused}
            muted
            playsInline
            loop
            preload="none"
            disablePictureInPicture
            aria-hidden="true"
            tabIndex={-1}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onError={() => { setFailed(true); setPlaying(false); }}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
      </div>
      {hasVideo ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={controlLabel}
          title={controlLabel}
          className="absolute right-3 bottom-2 inline-flex h-11 w-11 items-center justify-center rounded-full border border-citrus/25 bg-paper text-citrus focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-citrus sm:right-4"
        >
          {isPlaying ? (
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
              <rect x="4" y="3.5" width="3" height="11" rx="1" />
              <rect x="11" y="3.5" width="3" height="11" rx="1" />
            </svg>
          ) : (
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="currentColor">
              <path d="M5 3.5a.7.7 0 0 1 1.05-.61l9 5.5a.7.7 0 0 1 0 1.22l-9 5.5A.7.7 0 0 1 5 14.5z" />
            </svg>
          )}
        </button>
      ) : null}
    </div>
  );
}
