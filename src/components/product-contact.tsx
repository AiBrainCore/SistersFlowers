"use client";
import { useState } from "react";
import Image from "next/image";
import type { Locale } from "@/i18n/config";
import type { ContactSettings } from "@/lib/product-contact-settings";
import { contactCopy, productContactLinks } from "@/lib/product-contact";

export function ProductContact({ locale, settings, message, slug }: {
  locale: Locale; settings: ContactSettings; message: string; slug: string;
}) {
  const links = productContactLinks(settings, message);
  const copy = contactCopy[locale];
  const [manualOpen, setManualOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  function track(channel: string) {
    const body = JSON.stringify({ slug, city: settings.citySlug, channel });
    if (navigator.sendBeacon?.("/api/products/contact-click", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/products/contact-click", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  }
  async function copyMessage() {
    try { await navigator.clipboard.writeText(message); setCopied(true); }
    catch { setCopied(false); }
  }
  const iconButton = "inline-flex h-11 w-11 items-center justify-center rounded-full border border-forest/15 bg-white";
  return <section className="mt-4" aria-label={copy.title}>
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-sm text-forest">{copy.title}</p>
      <button
        type="button"
        aria-label="Zalo"
        onClick={() => { setManualOpen(true); setCopied(false); }}
        className={iconButton}
      >
        <Image src="/brand/social/zalo.png" alt="" width={22} height={22} />
      </button>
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
        <button type="button" onClick={copyMessage}>{copied ? copy.copied : copy.copy}</button>
        <a href={links.zalo} onClick={() => track("zalo")} target="_blank" rel="noopener noreferrer">{copy.open} · Zalo</a>
      </div>
    </div> : null}
  </section>;
}
