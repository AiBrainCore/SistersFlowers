"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  day: string;
  todayYmd: string;
  prevHref: string;
  nextHref: string;
  label: string;
  prevLabel: string;
  nextLabel: string;
  pickLabel: string;
  todayLabel: string;
  locale: string;
  city?: string;
  status?: string;
  calendar?: string;
};

function hrefForDay(
  ymd: string,
  todayYmd: string,
  city?: string,
  status?: string,
  calendar?: string,
) {
  const q = new URLSearchParams();
  if (city && city !== "all") q.set("city", city);
  if (status && status !== "all") q.set("status", status);
  if (calendar && calendar !== "work") q.set("calendar", calendar);
  if (ymd !== todayYmd) q.set("day", ymd);
  const s = q.toString();
  return s ? `/admin/orders?${s}` : "/admin/orders";
}

function localeTag(locale: string) {
  if (locale === "vi") return "vi-VN";
  if (locale === "ru") return "ru-RU";
  if (locale === "ko") return "ko-KR";
  if (locale === "zh") return "zh-CN";
  return "en-GB";
}

function ymdParts(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return { y, m, d };
}

function toYmd(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function pinOrdersTop() {
  window.scrollTo({ top: 0, left: 0, behavior: "auto" });
}

/** Center date + left/right day arrows, with a month calendar for jumping. */
export function OrderDayNav({
  day,
  todayYmd,
  prevHref,
  nextHref,
  label,
  prevLabel,
  nextLabel,
  pickLabel,
  todayLabel,
  locale,
  city,
  status,
  calendar,
}: Props) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const selected = ymdParts(day);
  const [viewY, setViewY] = useState(selected.y);
  const [viewM, setViewM] = useState(selected.m);

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    pinOrdersTop();
    const frame = window.requestAnimationFrame(pinOrdersTop);
    return () => window.cancelAnimationFrame(frame);
  }, [day]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [open]);

  const tag = localeTag(locale);
  const monthLabel = new Intl.DateTimeFormat(tag, {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(viewY, viewM - 1, 1)));

  const weekdays = useMemo(() => {
    // 2026-06-01 is a Monday. Build Mon–Sun labels for the active locale.
    return Array.from({ length: 7 }, (_, i) =>
      new Intl.DateTimeFormat(tag, { weekday: "short" }).format(
        new Date(Date.UTC(2026, 5, 1 + i)),
      ),
    );
  }, [tag]);

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(viewY, viewM - 1, 1));
    const pad = (first.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(viewY, viewM, 0)).getUTCDate();
    const items: Array<{ ymd: string; dayNum: number } | null> = [];
    for (let i = 0; i < pad; i += 1) items.push(null);
    for (let d = 1; d <= count; d += 1) {
      items.push({ ymd: toYmd(viewY, viewM, d), dayNum: d });
    }
    return items;
  }, [viewY, viewM]);

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewY, viewM - 1 + delta, 1));
    setViewY(next.getUTCFullYear());
    setViewM(next.getUTCMonth() + 1);
  }

  function goTo(ymd: string) {
    setOpen(false);
    pinOrdersTop();
    router.push(hrefForDay(ymd, todayYmd, city, status, calendar), {
      scroll: false,
    });
  }

  return (
    <div className="admin-orders-day-wrap" ref={rootRef}>
      <div className="admin-orders-day-nav" role="navigation" aria-label={pickLabel}>
        <Link
          href={prevHref}
          scroll={false}
          className="admin-orders-day-arrow"
          aria-label={prevLabel}
          onClick={() => {
            setOpen(false);
            pinOrdersTop();
          }}
        >
          ‹
        </Link>
        <button
          type="button"
          className="admin-orders-day-center"
          aria-label={pickLabel}
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => {
            setViewY(selected.y);
            setViewM(selected.m);
            setOpen((value) => !value);
          }}
        >
          <span className="admin-orders-day-center-label">{label}</span>
        </button>
        <Link
          href={nextHref}
          scroll={false}
          className="admin-orders-day-arrow"
          aria-label={nextLabel}
          onClick={() => {
            setOpen(false);
            pinOrdersTop();
          }}
        >
          ›
        </Link>
      </div>

      {open ? (
        <div
          className="admin-orders-cal"
          role="dialog"
          aria-modal="true"
          aria-label={pickLabel}
        >
          <div className="admin-orders-cal-head">
            <button
              type="button"
              className="admin-orders-cal-nav"
              aria-label={prevLabel}
              onClick={() => shiftMonth(-1)}
            >
              ‹
            </button>
            <strong>{monthLabel}</strong>
            <button
              type="button"
              className="admin-orders-cal-nav"
              aria-label={nextLabel}
              onClick={() => shiftMonth(1)}
            >
              ›
            </button>
          </div>
          <div className="admin-orders-cal-week" aria-hidden>
            {weekdays.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="admin-orders-cal-grid">
            {cells.map((cell, index) =>
              cell ? (
                <button
                  key={cell.ymd}
                  type="button"
                  className={[
                    "admin-orders-cal-day",
                    cell.ymd === day ? "on" : "",
                    cell.ymd === todayYmd ? "today" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-current={cell.ymd === day ? "date" : undefined}
                  onClick={() => goTo(cell.ymd)}
                >
                  {cell.dayNum}
                </button>
              ) : (
                <span key={`pad-${index}`} className="admin-orders-cal-pad" />
              ),
            )}
          </div>
          <button
            type="button"
            className="admin-orders-cal-today"
            onClick={() => goTo(todayYmd)}
          >
            {todayLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
