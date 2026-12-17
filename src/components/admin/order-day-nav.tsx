"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";

type Props = {
  day: string;
  todayYmd: string;
  prevHref: string;
  nextHref: string;
  label: string;
  prevLabel: string;
  nextLabel: string;
  pickLabel: string;
  /** Optional filters preserved when picking a date. */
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

/** Center date + left/right day arrows (mobile + desktop). */
export function OrderDayNav({
  day,
  todayYmd,
  prevHref,
  nextHref,
  label,
  prevLabel,
  nextLabel,
  pickLabel,
  city,
  status,
  calendar,
}: Props) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  function openPicker() {
    const el = inputRef.current;
    if (!el) return;
    // Avoid opacity:0 full-size overlay — iOS expands it and pushes the page.
    const picker = el as HTMLInputElement & { showPicker?: () => void };
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker();
        return;
      } catch {
        /* fall through to click() */
      }
    }
    el.click();
  }

  return (
    <div className="admin-orders-day-nav" role="navigation" aria-label={pickLabel}>
      <Link
        href={prevHref}
        className="admin-orders-day-arrow"
        aria-label={prevLabel}
      >
        ‹
      </Link>
      <button
        type="button"
        className="admin-orders-day-center"
        aria-label={pickLabel}
        onClick={openPicker}
      >
        <span className="admin-orders-day-center-label">{label}</span>
      </button>
      <input
        ref={inputRef}
        type="date"
        className="admin-orders-day-input"
        value={day}
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const next = e.target.value;
          if (/^\d{4}-\d{2}-\d{2}$/.test(next)) {
            router.push(hrefForDay(next, todayYmd, city, status, calendar));
          }
        }}
      />
      <Link
        href={nextHref}
        className="admin-orders-day-arrow"
        aria-label={nextLabel}
      >
        ›
      </Link>
    </div>
  );
}
