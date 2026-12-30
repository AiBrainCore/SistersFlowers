"use client";
import { useState } from "react";
import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { ContactSettings } from "@/lib/product-contact-settings";
import { contactCopy, productContactLinks } from "@/lib/product-contact";
import { trackProductContactClick } from "@/lib/analytics";
import { excludeAnalyticsInBrowser } from "@/lib/gtm";

export function ProductContact({ locale, settings, message, slug }: {
  locale: Locale; settings: ContactSettings; message: string; slug: string;
}) {
  const links = productContactLinks(settings, message);
  const copy = contactCopy[locale];
  const [manualOpen, setManualOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  function track(channel: "zalo" | "whatsapp") {
    // Keep the existing first-party report and GA4 intent signal separate.
    if (excludeAnalyticsInBrowser(window.location.pathname, document.cookie)) return;
    try {
      trackProductContactClick({ slug, city: settings.citySlug, channel, locale });
    } catch {
      // Analytics must never interrupt the customer's chat navigation.
    }
    const body = JSON.stringify({ slug, city: settings.citySlug, channel });
    try {
      if (navigator.sendBeacon?.("/api/products/contact-click", new Blob([body], { type: "application/json" }))) return;
    } catch {
      // Fall back to a keepalive request when beacon is unavailable.
    }
    void fetch("/api/products/contact-click", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  }
  async function copyMessage() {
    try { await navigator.clipboard.writeText(message); setCopied(true); }
    catch { setCopied(false); }
  }
  const iconButton = "inline-flex h-11 w-11 items-center justify-center rounded-full border border-forest/15 bg-white";
  return <section className="mt-4" aria-label={copy.title}>
    <div className="flex flex-wrap items-center gap-2">
      <p className="basis-full text-sm text-forest">{copy.title}</p>
      <a
        href={links.zalo}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          setManualOpen(true);
          setCopied(false);
          // Copy while the click has user activation; opening Zalo never
          // depends on clipboard permission or a successful analytics call.
          void copyMessage();
          track("zalo");
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-forest/20 bg-white px-3 text-sm font-medium text-forest hover:bg-cream focus-visible:outline-2 focus-visible:outline-citrus"
      >
        <Image src="/brand/social/zalo.png" alt="" width={22} height={22} />
        <span>{copy.orderViaZalo}</span>
      </a>
      <a
        href={links.whatsapp}
        aria-label="WhatsApp"
        onClick={() => track("whatsapp")}
        target="_blank"
        rel="noopener noreferrer"
        className={iconButton}
      >
        <Image src="/brand/social/whatsapp.png" alt="" width={22} height={22} />
      </a>
    </div>
    {manualOpen ? <div className="mt-3 space-y-2 rounded-2xl border border-forest/15 p-3">
      <p className="text-sm text-moss">{copy.manual}</p>
      <textarea readOnly value={message} onFocus={(e) => e.currentTarget.select()} aria-label={copy.title}
        className="min-h-32 w-full rounded-xl border border-forest/15 bg-white p-2 text-sm text-forest" />
      <div className="flex flex-wrap gap-3 text-sm text-citrus">
        <button type="button" className="inline-flex min-h-11 items-center" onClick={copyMessage}>{copied ? copy.copied : copy.copy}</button>
        <a href={links.zalo} className="inline-flex min-h-11 items-center" onClick={() => track("zalo")} target="_blank" rel="noopener noreferrer">{copy.open} · Zalo</a>
      </div>
    </div> : null}
  </section>;
}
