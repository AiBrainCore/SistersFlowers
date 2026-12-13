"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/config";

const DISMISS_KEY = "sf_xmas_banner_dismissed_2025";
const PRODUCT_HREF = "/shop/decorated-christmas-tree";

type Copy = {
  kicker: string;
  title: string;
  body: string;
  cta: string;
  dismiss: string;
  imageAlt: string;
};

/** Inline seasonal promo — no overlay, no modal, dismissible. */
export function ChristmasTreesBanner({
  locale,
  copy,
}: {
  locale: Locale;
  copy: Copy;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(DISMISS_KEY) === "1") return;
    } catch {
      /* private mode */
    }
    setVisible(true);
  }, []);

  if (!visible) return null;

  const href = `/${locale}${PRODUCT_HREF}`;

  return (
    <aside className="christmas-trees-banner" aria-label={copy.title}>
      <div className="christmas-trees-banner-inner">
        <div className="christmas-trees-banner-side christmas-trees-banner-side--start">
          <p className="christmas-trees-banner-kicker">{copy.kicker}</p>
          <p className="christmas-trees-banner-title">{copy.title}</p>
        </div>

        <Link href={href} className="christmas-trees-banner-media">
          <Image
            src="/catalog/christmas-trees/01.webp"
            alt={copy.imageAlt}
            width={280}
            height={340}
            className="christmas-trees-banner-img"
            sizes="(min-width: 1024px) 200px, (min-width: 768px) 160px, 96px"
            quality={70}
            loading="lazy"
          />
        </Link>

        <div className="christmas-trees-banner-side christmas-trees-banner-side--end">
          <p className="christmas-trees-banner-body">{copy.body}</p>
          <Link href={href} className="christmas-trees-banner-cta">
            {copy.cta}
          </Link>
        </div>

        <button
          type="button"
          className="christmas-trees-banner-dismiss"
          aria-label={copy.dismiss}
          onClick={() => {
            try {
              window.localStorage.setItem(DISMISS_KEY, "1");
            } catch {
              /* ignore */
            }
            setVisible(false);
          }}
        >
          ×
        </button>
      </div>
    </aside>
  );
}
