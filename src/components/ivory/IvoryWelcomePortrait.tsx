"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { Locale } from "@/i18n/config";
import {
  canPlayIvoryGreeting,
  ivoryGreetingControls,
  IVORY_GREETING_POSTER,
  IVORY_GREETING_ANIMATION,
  IVORY_GREETING_DURATION_MS,
  IVORY_GREETING_PIXELS,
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

function useIvoryMotionAllowed() {
  return useSyncExternalStore(subscribeMotion, motionAllowed, () => false);
}

/**
 * A real alpha-channel animated image, not a video or a CSS-moving still.
 * The static matching portrait is always SSR-safe. Motion works without a
 * media autoplay grant (especially useful on mobile Safari).
 */
export function IvoryAvatar({
  className = "h-12 w-12",
  animate = true,
  defer = false,
  once = false,
  onMotionError,
}: {
  className?: string;
  animate?: boolean;
  /** The global launcher waits until page load/idle; chat header needs no delay. */
  defer?: boolean;
  /** A short closed-launcher greeting ends naturally; chat has a pause control. */
  once?: boolean;
  onMotionError?: () => void;
}) {
  const allowMotion = useIvoryMotionAllowed();
  const [idleReady, setIdleReady] = useState(false);
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadedAnimation, setLoadedAnimation] = useState(false);

  useEffect(() => {
    if (!defer || !animate || !allowMotion || idleReady) return;
    let idleId: number | undefined;
    let timer: number | undefined;
    function start() {
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(() => setIdleReady(true), { timeout: 2500 });
      } else {
        timer = window.setTimeout(() => setIdleReady(true), 750);
      }
    }
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [defer, animate, allowMotion, idleReady]);

  const animated = animate && allowMotion && (!defer || idleReady) && !finished && !failed;
  useEffect(() => {
    if (!animated || !once || !loadedAnimation) return;
    const timer = window.setTimeout(() => setFinished(true), IVORY_GREETING_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [animated, once, loadedAnimation]);

  return (
    <span
      data-testid="ivory-avatar"
      data-motion={animated ? "animated" : "static"}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ${className}`}
    >
      <Image
        key={animated ? "loop" : "poster"}
        src={animated ? IVORY_GREETING_ANIMATION : IVORY_GREETING_POSTER}
        width={IVORY_GREETING_PIXELS}
        height={IVORY_GREETING_PIXELS}
        alt=""
        unoptimized
        decoding="async"
        className="h-full w-full object-contain"
        onError={animated ? () => { setFailed(true); onMotionError?.(); } : undefined}
        onLoad={animated && once ? () => setLoadedAnimation(true) : undefined}
      />
    </span>
  );
}

/** A compact circular conversational avatar. Tapping it pauses/resumes
 * motion; the tiny icon is a motion accessibility control, not a player. */
export function IvoryHeaderAvatar({ locale, animate = true }: { locale: Locale; animate?: boolean }) {
  const allowMotion = useIvoryMotionAllowed();
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const motionControl = animate && allowMotion && !failed;
  const label = paused ? ivoryGreetingControls[locale].play : ivoryGreetingControls[locale].pause;
  const avatar = (
    <IvoryAvatar
      animate={motionControl && !paused}
      onMotionError={() => setFailed(true)}
      className="h-12 w-12 bg-[#f5e5d8] ring-1 ring-citrus/20"
    />
  );
  if (!motionControl) return avatar;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setPaused(value => !value)}
      className="relative inline-flex h-12 w-12 shrink-0 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-citrus"
    >
      {avatar}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-paper bg-citrus text-white"
      >
        <svg width="8" height="8" viewBox="0 0 12 12" fill="currentColor">
          {paused ? <path d="M3 1.5 10 6l-7 4.5z" /> : <><rect x="2.5" y="2" width="2.5" height="8" rx=".7" /><rect x="7" y="2" width="2.5" height="8" rx=".7" /></>}
        </svg>
      </span>
    </button>
  );
}
