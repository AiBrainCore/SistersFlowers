"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Locale } from "@/i18n/config";

export type WorkshopCalendarMarker = {
  /** YYYY-MM-DD (session calendar day) */
  date: string;
  kind: "past" | "upcoming";
  slug: string;
  title: string;
};

type Props = {
  locale: Locale;
  markers: WorkshopCalendarMarker[];
  labels: {
    title: string;
    legendPast: string;
    legendUpcoming: string;
    legendToday: string;
    prevMonth: string;
    nextMonth: string;
    openEvent: string;
  };
  className?: string;
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function dayKey(year: number, monthIndex: number, day: number) {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function parseInitialMonth(markers: WorkshopCalendarMarker[], today: string) {
  const upcoming = markers
    .filter((m) => m.kind === "upcoming")
    .map((m) => m.date)
    .sort();
  if (upcoming[0]) {
    const [y, m] = upcoming[0].split("-").map(Number);
    return { year: y, monthIndex: m - 1 };
  }
  const past = markers
    .filter((m) => m.kind === "past")
    .map((m) => m.date)
    .sort();
  const latestPast = past[past.length - 1];
  if (latestPast) {
    const [y, m] = latestPast.split("-").map(Number);
    return { year: y, monthIndex: m - 1 };
  }
  const [y, m] = today.split("-").map(Number);
  return { year: y, monthIndex: m - 1 };
}

export function WorkshopsMonthCalendar({
  locale,
  markers,
  labels,
  className,
}: Props) {
  const intlLocale =
    locale === "vi"
      ? "vi-VN"
      : locale === "ru"
        ? "ru-RU"
        : locale === "ko"
          ? "ko-KR"
          : locale === "zh"
            ? "zh-CN"
            : "en-GB";

  const today = useMemo(
    () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date()),
    [],
  );

  const initial = useMemo(
    () => parseInitialMonth(markers, today),
    [markers, today],
  );
  const [year, setYear] = useState(initial.year);
  const [monthIndex, setMonthIndex] = useState(initial.monthIndex);

  const byDate = useMemo(() => {
    const map = new Map<string, WorkshopCalendarMarker[]>();
    for (const marker of markers) {
      const list = map.get(marker.date) ?? [];
      list.push(marker);
      map.set(marker.date, list);
    }
    return map;
  }, [markers]);

  const weekdayLabels = useMemo(() => {
    // Monday-first labels for a fixed week in 2024.
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.UTC(2024, 0, 1 + i));
      return new Intl.DateTimeFormat(intlLocale, { weekday: "narrow" }).format(
        d,
      );
    });
  }, [intlLocale]);

  const monthTitle = useMemo(
    () =>
      new Intl.DateTimeFormat(intlLocale, {
        month: "long",
        year: "numeric",
      }).format(new Date(year, monthIndex, 1)),
    [intlLocale, year, monthIndex],
  );

  const cells = useMemo(() => {
    const first = new Date(year, monthIndex, 1);
    // Convert JS Sunday=0 week to Monday-first offset
    const jsDow = first.getDay();
    const mondayOffset = (jsDow + 6) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const total = Math.ceil((mondayOffset + daysInMonth) / 7) * 7;
    return Array.from({ length: total }, (_, i) => {
      const day = i - mondayOffset + 1;
      if (day < 1 || day > daysInMonth) return null;
      return day;
    });
  }, [year, monthIndex]);

  function shiftMonth(delta: number) {
    const d = new Date(year, monthIndex + delta, 1);
    setYear(d.getFullYear());
    setMonthIndex(d.getMonth());
  }

  return (
    <section
      className={[
        "rounded-[1.5rem] border border-forest/10 bg-gradient-to-br from-white/90 via-cream/80 to-[#f3e4d8]/70 p-4 shadow-[0_12px_40px_rgba(26,23,20,0.05)] sm:p-5",
        className || "",
      ].join(" ")}
      aria-label={labels.title}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] tracking-[0.2em] text-citrus uppercase">
            {labels.title}
          </p>
          <h2 className="serif mt-1 text-xl text-forest capitalize sm:text-2xl">
            {monthTitle}
          </h2>
        </div>
        <div className="flex shrink-0 gap-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-forest/15 bg-white/80 text-forest transition hover:border-citrus/40 hover:text-citrus"
            aria-label={labels.prevMonth}
          >
            ‹
          </button>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-forest/15 bg-white/80 text-forest transition hover:border-citrus/40 hover:text-citrus"
            aria-label={labels.nextMonth}
          >
            ›
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] tracking-wide text-moss uppercase">
        {weekdayLabels.map((label, i) => (
          <div key={`${label}-${i}`} className="py-1">
            {label}
          </div>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (day == null) {
            return <div key={`empty-${i}`} className="aspect-square" />;
          }
          const key = dayKey(year, monthIndex, day);
          const dayMarkers = byDate.get(key) ?? [];
          const hasUpcoming = dayMarkers.some((m) => m.kind === "upcoming");
          const hasPast = dayMarkers.some((m) => m.kind === "past");
          const isToday = key === today;
          const primary = dayMarkers[0];
          const inner = (
            <span
              className={[
                "relative flex h-full w-full flex-col items-center justify-center rounded-xl text-sm transition",
                isToday
                  ? "bg-citrus text-white shadow-sm"
                  : dayMarkers.length
                    ? "bg-white/90 text-forest hover:bg-white"
                    : "text-forest/70 hover:bg-white/60",
              ].join(" ")}
            >
              <span className="leading-none">{day}</span>
              {dayMarkers.length ? (
                <span className="mt-1 flex items-center gap-0.5" aria-hidden>
                  {hasPast ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#c24712]" />
                  ) : null}
                  {hasUpcoming ? (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2f6b4f]" />
                  ) : null}
                </span>
              ) : (
                <span className="mt-1 h-1.5" aria-hidden />
              )}
            </span>
          );

          if (primary) {
            return (
              <Link
                key={key}
                href={`/${locale}/workshops/${primary.slug}`}
                className="aspect-square"
                title={`${primary.title} — ${labels.openEvent}`}
              >
                {inner}
              </Link>
            );
          }

          return (
            <div key={key} className="aspect-square">
              {inner}
            </div>
          );
        })}
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-moss">
        <li className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#c24712]" aria-hidden />
          {labels.legendPast}
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#2f6b4f]" aria-hidden />
          {labels.legendUpcoming}
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-citrus" aria-hidden />
          {labels.legendToday}
        </li>
      </ul>

    </section>
  );
}
