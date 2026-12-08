"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import { LOCALE_COOKIE, localeNativeLabels, locales } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { IconGlobe } from "@/components/nav-icons";

function rememberLocale(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale};path=/;max-age=31536000;samesite=lax`;
}

/** Path for the same page under another locale (keeps query string). */
function localeHref(pathname: string, item: Locale) {
  const rest = pathname.split("/").slice(2).join("/");
  const search =
    typeof window !== "undefined" ? window.location.search : "";
  return `/${item}${rest ? `/${rest}` : ""}${search}`;
}

/**
 * Soft Next.js <Link> navigations can reuse a stale `[locale]` layout RSC
 * payload — UI stays in the old language until a hard refresh, and the logo
 * still points at `/${oldLocale}`. Full assign matches a manual refresh.
 */
function switchLocale(locale: Locale, href: string) {
  rememberLocale(locale);
  window.location.assign(href);
}

export function LanguageSwitch({
  locale,
  dictionary,
  variant = "desktop",
  tone = "default",
}: {
  locale: Locale;
  dictionary: Dictionary;
  /** desktop = compact globe trigger; panel = full list for mobile drawer */
  variant?: "desktop" | "panel";
  /** onBrand = white controls for the citrus glass header */
  tone?: "default" | "onBrand";
}) {
  const pathname = usePathname() || "/";
  const t = dictionary.language;

  if (variant === "panel") {
    return (
      <div className="space-y-1">
        <p className="px-1 text-[10px] tracking-[0.16em] text-moss uppercase">
          {t.label}
        </p>
        <div className="flex flex-col gap-1">
          {locales.map((item) => {
            const selected = item === locale;
            const href = localeHref(pathname, item);
            return (
              <Link
                key={item}
                href={href}
                prefetch={false}
                scroll={false}
                onClick={(event) => {
                  event.preventDefault();
                  if (selected) return;
                  switchLocale(item, href);
                }}
                className={`flex min-h-11 items-center justify-between rounded-xl px-3 text-sm transition ${
                  selected
                    ? "bg-citrus/12 text-forest"
                    : "text-forest hover:bg-cream/80"
                }`}
              >
                <span>{localeNativeLabels[item]}</span>
                {selected ? (
                  <span className="text-citrus" aria-hidden>
                    ✓
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <LanguageDropdown
      locale={locale}
      dictionary={dictionary}
      tone={tone}
    />
  );
}

function LanguageDropdown({
  locale,
  dictionary,
  tone = "default",
}: {
  locale: Locale;
  dictionary: Dictionary;
  tone?: "default" | "onBrand";
}) {
  const onBrand = tone === "onBrand";
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const t = dictionary.language;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={t.label}
        title={t.label}
        onClick={() => setOpen((v) => !v)}
        className={
          onBrand
            ? "inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white transition hover:bg-white/25 sm:h-10 sm:w-10"
            : "inline-flex h-9 w-9 items-center justify-center rounded-full border border-forest/12 bg-white/55 text-forest transition hover:border-citrus/35 sm:h-10 sm:w-10"
        }
      >
        {/* Icon-only — matches bag / account; language names stay in the menu */}
        <IconGlobe className="h-4 w-4" />
      </button>

      {open ? (
        <div
          role="listbox"
          aria-label={t.label}
          className="glass-menu absolute top-full right-0 z-50 mt-1.5 min-w-[11.5rem] rounded-2xl p-2"
        >
          {locales.map((item) => {
            const selected = item === locale;
            const href = localeHref(pathname, item);
            return (
              <Link
                key={item}
                role="option"
                aria-selected={selected}
                href={href}
                prefetch={false}
                scroll={false}
                onClick={(event) => {
                  event.preventDefault();
                  setOpen(false);
                  if (selected) return;
                  switchLocale(item, href);
                }}
                className={`flex min-h-11 items-center justify-between gap-3 rounded-xl px-3 text-sm normal-case tracking-normal transition ${
                  selected
                    ? "bg-citrus/12 text-forest"
                    : "text-forest hover:bg-cream/70"
                }`}
              >
                <span>{localeNativeLabels[item]}</span>
                {selected ? (
                  <span className="text-citrus" aria-hidden>
                    ✓
                  </span>
                ) : null}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
