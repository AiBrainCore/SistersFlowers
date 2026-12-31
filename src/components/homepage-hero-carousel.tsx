"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./homepage-hero.module.css";

const ROTATE_MS = 7000;
const AUTOPLAY_MEDIA = "(min-width: 768px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

export type HeroCarouselLabels = {
  label: string;
  previous: string;
  next: string;
  slide: string;
  pause: string;
  resume: string;
};

function requestPhoto(panel?: Element) {
  // Install picture sources first: art direction must choose one file, not start both.
  panel?.querySelectorAll<HTMLImageElement | HTMLSourceElement>("[data-hero-srcset]").forEach((source) => {
    source.setAttribute("srcset", source.getAttribute("data-hero-srcset")!);
    source.removeAttribute("data-hero-srcset");
  });
  const image = panel?.querySelector<HTMLImageElement>("img[data-hero-src]");
  if (image?.dataset.heroSrc) {
    image.src = image.dataset.heroSrc;
    delete image.dataset.heroSrc;
  }
}

export function HomeHeroCarousel({ slides, labels, autoplay, heading }: {
  slides: { id: string; node: ReactNode }[];
  labels: HeroCarouselLabels;
  autoplay: boolean;
  heading: ReactNode;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [focused, setFocused] = useState(false);
  const [visibleDesktop, setVisibleDesktop] = useState(false);
  const [settled, setSettled] = useState(true);
  const settleTimer = useRef<number | undefined>(undefined);
  const count = slides.length;

  function navigate(target: number) {
    const track = rail.current;
    if (!track || !count) return;
    const next = (target + count) % count;
    requestPhoto(track.children[next]);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: next * track.clientWidth, behavior: reduced || Math.abs(next - index) > 1 ? "instant" : "smooth" });
  }

  useEffect(() => {
    if (!autoplay || count < 2) return;
    const media = window.matchMedia(AUTOPLAY_MEDIA);
    function check() {
      setVisibleDesktop(document.readyState === "complete" && !document.hidden && media.matches);
    }
    check();
    window.addEventListener("load", check);
    document.addEventListener("visibilitychange", check);
    media.addEventListener("change", check);
    return () => {
      window.removeEventListener("load", check);
      document.removeEventListener("visibilitychange", check);
      media.removeEventListener("change", check);
    };
  }, [autoplay, count]);

  useEffect(() => {
    if (!autoplay || !visibleDesktop || paused || hovering || focused || !settled || count < 2) return;
    const timer = window.setTimeout(() => {
      const track = rail.current;
      if (!track || document.hidden || !window.matchMedia(AUTOPLAY_MEDIA).matches ||
          track.closest("section")?.matches(":hover, :focus-within")) return;
      const next = (index + 1) % count;
      requestPhoto(track.children[next]);
      track.scrollTo({ left: next * track.clientWidth, behavior: next === 0 ? "instant" : "smooth" });
    }, ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [autoplay, visibleDesktop, count, index, paused, hovering, focused, settled]);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  const slideLabel = (position: number) => labels.slide
    .replace("{index}", String(position + 1)).replace("{total}", String(count));

  return (
    <section
      aria-label={labels.label}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovering(true);
      }}
      onPointerLeave={() => setHovering(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      <h1 className={styles.stableHeading}>{heading}</h1>
      {count < 2 ? slides[0]?.node ?? null : (
        <>
      <div
        ref={rail}
        className={styles.rail}
        tabIndex={0}
        onPointerDown={(event) => {
          if (event.pointerType === "mouse") return;
          requestPhoto(event.currentTarget.children[index - 1]);
          requestPhoto(event.currentTarget.children[index + 1]);
        }}
        onScroll={(event) => {
          const track = event.currentTarget;
          if (!track.clientWidth) return;
          const current = Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth)));
          requestPhoto(track.children[current]);
          setIndex(current);
          if (autoplay && visibleDesktop) {
            setSettled(false);
            window.clearTimeout(settleTimer.current);
            settleTimer.current = window.setTimeout(() => setSettled(true), 180);
          }
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          let next: number;
          if (event.key === "ArrowRight") next = index + 1;
          else if (event.key === "ArrowLeft") next = index - 1;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = count - 1;
          else return;
          event.preventDefault();
          navigate(next);
        }}
      >
        {slides.map(({ id, node }, i) => (
          <div className={styles.panel} key={id} role="group" aria-label={slideLabel(i)} inert={i !== index}>
            {node}
          </div>
        ))}
      </div>
      <div className={styles.controls}>
        <button type="button" className={styles.control} aria-label={labels.previous} onClick={() => navigate(index - 1)}>‹</button>
        {slides.map(({ id }, i) => (
          <button type="button" className={`${styles.control} ${styles.dots}`} key={id} aria-label={slideLabel(i)}
            aria-current={i === index ? "true" : undefined} onClick={() => navigate(i)}>
            <span className={styles.dot} />
          </button>
        ))}
        <span className="text-xs text-moss min-[480px]:hidden">{slideLabel(index)}</span>
        <button type="button" className={styles.control} aria-label={labels.next} onClick={() => navigate(index + 1)}>›</button>
        {autoplay && (
          <button type="button" className={`${styles.control} ${styles.stopFlag}`}
            aria-label={paused ? labels.resume : labels.pause} onClick={() => setPaused(!paused)}>
            {paused ? "▶" : "Ⅱ"}
          </button>
        )}
      </div>
        </>
      )}
    </section>
  );
}
