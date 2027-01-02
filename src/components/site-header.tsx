"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import {
  categoryDisplayName,
  OCCASION_NAV_SLUGS,
  type CategoryPublic,
} from "@/lib/category-constants";
import { useCart } from "@/context/cart-context";
import { LanguageSwitch } from "@/components/language-switch";
import { BrandLogo } from "@/components/brand-logo";
import { HeaderSearch } from "@/components/header-search";
import { IconAccount, IconBag } from "@/components/nav-icons";

type OccasionLink = Pick<
  CategoryPublic,
  "slug" | "nameEn" | "nameVi" | "productCount"
>;

const OCCASION_FALLBACK: Record<
  (typeof OCCASION_NAV_SLUGS)[number],
  { en: string; vi: string }
> = {
  christmas: { en: "Christmas", vi: "Giáng sinh" },
  birthday: { en: "Birthday", vi: "Sinh nhật" },
  romance: { en: "Romance", vi: "Lãng mạn" },
  congratulations: { en: "Congratulations", vi: "Chúc mừng" },
  anniversary: { en: "Anniversary", vi: "Kỷ niệm" },
  graduation: { en: "Graduation", vi: "Tốt nghiệp" },
  wedding: { en: "Wedding", vi: "Cưới hỏi" },
  condolences: { en: "Condolences", vi: "Chia buồn" },
  everyday: { en: "Everyday", vi: "Hàng ngày" },
};

export function SiteHeader({
  locale,
  dictionary,
  occasions,
}: {
  locale: Locale;
  dictionary: Dictionary;
  occasions: OccasionLink[];
}) {
  const { count, setOpen } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<"occasions" | "services" | null>(
    null,
  );
  const [mobileOccasions, setMobileOccasions] = useState(true);
  const [mobileServices, setMobileServices] = useState(false);
  const navRef = useRef<HTMLElement>(null);

  const occasionList = useMemo(() => {
    const bySlug = new Map(occasions.map((o) => [o.slug, o]));
    return OCCASION_NAV_SLUGS.map((slug) => {
      const found = bySlug.get(slug);
      if (found) return found;
      const fb = OCCASION_FALLBACK[slug];
      return {
        slug,
        nameEn: fb.en,
        nameVi: fb.vi,
        productCount: 0,
      } satisfies OccasionLink;
    });
  }, [occasions]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setOpenGroup(null);
      }
    }
    function onClick(event: MouseEvent) {
      if (!navRef.current?.contains(event.target as Node)) {
        setOpenGroup(null);
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const label = (item: OccasionLink) => categoryDisplayName(item, locale);

  const closeAll = () => {
    setMenuOpen(false);
    setOpenGroup(null);
  };

  const servicesLinks = [
    {
      href: `/${locale}/weddings`,
      label: dictionary.nav.servicesWeddings,
    },
    {
      href: `/${locale}/hotels`,
      label: dictionary.nav.servicesHotels,
    },
    {
      href: `/${locale}/workshops`,
      label: dictionary.nav.workshops,
    },
  ];

  const dropdownClass =
    "glass-menu absolute top-full left-0 z-50 mt-1.5 min-w-[14rem] rounded-2xl p-2";

  return (
    <>
      <header className="site-header-bar sticky top-0 z-50 w-full">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-1.5 px-2.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3.5">
          {/* Brand only — city switching lives on hero / shop delivery bar */}
          <div className="min-w-0 flex-1 overflow-hidden pr-1 min-[1200px]:flex-none min-[1200px]:shrink-0 min-[1200px]:overflow-visible min-[1200px]:pr-0">
            <BrandLogo
              locale={locale}
              tone="onBrand"
              variant="wordmark"
              onClick={closeAll}
            />
          </div>

          {/* Centre nav — from 1200px to avoid cramped mid-widths */}
          <nav
            ref={navRef}
            className="hidden items-center gap-0.5 text-[13px] tracking-normal text-white/90 min-[1200px]:flex"
          >
            <Link
              href={`/${locale}/shop`}
              className="min-h-11 rounded-full px-2.5 py-2.5 transition hover:bg-white/12 hover:text-white lg:px-3"
            >
              {dictionary.nav.shop}
            </Link>

            <div className="relative">
              <button
                type="button"
                aria-expanded={openGroup === "occasions"}
                onClick={() =>
                  setOpenGroup((g) => (g === "occasions" ? null : "occasions"))
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 py-2.5 transition hover:bg-white/12 hover:text-white lg:px-3"
              >
                {dictionary.nav.occasions}
                <span aria-hidden className="text-[9px] text-white/70">
                  ▾
                </span>
              </button>
              {openGroup === "occasions" ? (
                <div className={dropdownClass}>
                  <Link href={`/${locale}/holidays`} onClick={closeAll} className="block min-h-11 rounded-xl px-3 py-2.5 normal-case tracking-normal font-semibold text-citrus hover:bg-cream/70">
                    {dictionary.nav.holidays}
                  </Link>
                  {occasionList.map((item) => (
                    <Link
                      key={item.slug}
                      href={`/${locale}/shop?category=${item.slug}`}
                      onClick={closeAll}
                      className="block min-h-11 rounded-xl px-3 py-2.5 normal-case tracking-normal text-forest hover:bg-cream/70"
                    >
                      {label(item)}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            <Link
              href={`/${locale}/custom`}
              className="min-h-11 rounded-full px-2.5 py-2.5 transition hover:bg-white/12 hover:text-white lg:px-3"
            >
              {dictionary.nav.custom}
            </Link>

            <div className="relative">
              <button
                type="button"
                aria-expanded={openGroup === "services"}
                onClick={() =>
                  setOpenGroup((g) => (g === "services" ? null : "services"))
                }
                className="inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 py-2.5 transition hover:bg-white/12 hover:text-white lg:px-3"
              >
                {dictionary.nav.services}
                <span aria-hidden className="text-[9px] text-white/70">
                  ▾
                </span>
              </button>
              {openGroup === "services" ? (
                <div className={`${dropdownClass} min-w-[15rem]`}>
                  {servicesLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeAll}
                      className="block min-h-11 rounded-xl px-3 py-2.5 normal-case tracking-normal text-forest hover:bg-cream/70"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>

            <Link
              href={`/${locale}/delivery`}
              className="min-h-11 rounded-full px-2.5 py-2.5 transition hover:bg-white/12 hover:text-white lg:px-3"
            >
              {dictionary.nav.delivery}
            </Link>
          </nav>

          {/*
            Mobile (<1200): Lupa · Language · Account · Cart · ☰
            Desktop (≥1200): Lupa · Language · Account · Cart
            Account stays in the citrus bar (not only inside hamburger) so guests can register.
          */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <div className="order-1">
              <Suspense fallback={null}>
                <HeaderSearch
                  locale={locale}
                  dictionary={dictionary}
                  variant="icon"
                  onNavigated={closeAll}
                />
              </Suspense>
            </div>

            <div className="order-2">
              <LanguageSwitch
                locale={locale}
                dictionary={dictionary}
                tone="onBrand"
              />
            </div>

            <Link
              href={`/${locale}/account`}
              onClick={closeAll}
              aria-label={dictionary.nav.account}
              title={dictionary.nav.account}
              className="order-3 relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white transition hover:bg-white/25 sm:h-10 sm:w-10"
            >
              <IconAccount className="h-4 w-4" />
              <span className="sr-only">{dictionary.nav.account}</span>
            </Link>

            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-label={dictionary.cart.openAria}
              title={dictionary.cart.openAria}
              className="relative order-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/35 bg-white/15 text-white transition hover:bg-white/25 sm:h-10 sm:w-10"
            >
              <IconBag className="h-4 w-4" />
              {count > 0 ? (
                <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-white px-1 text-[9px] font-medium text-citrus">
                  {count > 99 ? "99+" : count}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              className="order-5 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/35 bg-white/15 text-[13px] text-white sm:h-10 sm:w-10 min-[1200px]:hidden"
              aria-expanded={menuOpen}
              aria-controls="site-mobile-menu"
              aria-label={menuOpen ? dictionary.nav.close : dictionary.nav.menu}
              onClick={() => setMenuOpen((value) => !value)}
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>
        </div>
      </header>

      {/* Outside header: backdrop-filter on <header> otherwise traps position:fixed */}
      {menuOpen ? (
        <div
          id="site-mobile-menu"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-paper min-[1200px]:hidden"
        >
          <div className="flex h-14 items-center justify-between border-b border-citrus/15 px-4">
            <BrandLogo
              locale={locale}
              tone="onLight"
              variant="wordmark"
              onClick={closeAll}
            />
            <button
              type="button"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-forest/12 text-[13px] text-forest"
              aria-label={dictionary.nav.close}
              onClick={closeAll}
            >
              ✕
            </button>
          </div>
          <nav className="mx-auto flex h-[calc(100dvh-3.5rem)] max-w-6xl flex-col gap-1 overflow-y-auto px-4 py-5 sm:px-5">
            <Link
              href={`/${locale}/shop`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.shop}
            </Link>

            <button
              type="button"
              onClick={() => setMobileOccasions((v) => !v)}
              className="flex min-h-12 items-center justify-between border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.occasions}
              <span aria-hidden>{mobileOccasions ? "−" : "+"}</span>
            </button>
            {mobileOccasions ? (
              <div className="mb-2 space-y-1 border-b border-forest/10 pb-3 pl-3">
                <Link href={`/${locale}/holidays`} onClick={closeAll} className="flex min-h-11 items-center text-sm font-semibold text-citrus">
                  {dictionary.nav.holidays}
                </Link>
                {occasionList.map((item) => (
                  <Link
                    key={item.slug}
                    href={`/${locale}/shop?category=${item.slug}`}
                    onClick={closeAll}
                    className="flex min-h-11 items-center text-sm text-moss"
                  >
                    {label(item)}
                  </Link>
                ))}
              </div>
            ) : null}

            <Link
              href={`/${locale}/custom`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.custom}
            </Link>

            <button
              type="button"
              onClick={() => setMobileServices((v) => !v)}
              className="flex min-h-12 items-center justify-between border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.services}
              <span aria-hidden>{mobileServices ? "−" : "+"}</span>
            </button>
            {mobileServices ? (
              <div className="mb-2 space-y-1 border-b border-forest/10 pb-3 pl-3">
                {servicesLinks.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={closeAll}
                    className="flex min-h-11 items-center text-sm text-moss"
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            ) : null}

            <Link
              href={`/${locale}/delivery`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.delivery}
            </Link>
            <Link
              href={`/${locale}/contact`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.contact}
            </Link>
            <Link
              href={`/${locale}/about`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.about}
            </Link>
            <Link
              href={`/${locale}/journal`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.journal}
            </Link>
            <Link
              href={`/${locale}/workshops`}
              onClick={closeAll}
              className="flex min-h-12 items-center border-b border-forest/10 text-[15px] text-forest"
            >
              {dictionary.nav.workshops}
            </Link>
          </nav>
        </div>
      ) : null}
    </>
  );
}
