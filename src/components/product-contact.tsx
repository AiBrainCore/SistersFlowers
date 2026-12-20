"use client";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { ContactSettings } from "@/lib/product-contact-settings";
import { contactCopy, contactChannels, productContactLinks, type ContactChannel } from "@/lib/product-contact";

export function ProductContact({ locale, settings, message, slug }: {
  locale: Locale; settings: ContactSettings; message: string; slug: string;
}) {
  const links = productContactLinks(settings, message);
  const copy = contactCopy[locale];
  const [manualChannel, setManualChannel] = useState<Exclude<ContactChannel, "whatsapp"> | null>(null);
  const [copied, setCopied] = useState(false);
  function track(channel: string) {
    const body = JSON.stringify({ slug, city: settings.citySlug, channel });
    if (navigator.sendBeacon?.("/api/products/contact-click", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/products/contact-click", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  }
  const names = { zalo: "Zalo", messenger: "Messenger", whatsapp: "WhatsApp" };
  async function copyMessage() {
    try { await navigator.clipboard.writeText(message); setCopied(true); }
    catch { setCopied(false); }
  }
  const button = "rounded-full border border-forest/20 px-4 py-2 text-sm text-forest hover:border-citrus";
  return <section className="border-t border-forest/10 pt-4" aria-label={copy.title}>
    <p className="text-sm text-forest">{copy.title}</p>
    <div className="mt-2 flex flex-wrap gap-2">
      {contactChannels.map((channel) => channel === "whatsapp" ? (
        <a key={channel} href={links[channel]} onClick={() => track(channel)} target="_blank" rel="noopener noreferrer" className={button}>{names[channel]}</a>
      ) : links[channel] ? (
        <button key={channel} type="button" onClick={() => { setManualChannel(channel); setCopied(false); }} className={button}>{names[channel]}</button>
      ) : null)}
      <a href={links.call} onClick={() => track("call")} className={button}>{copy.call}</a>
    </div>
    {manualChannel ? <div className="mt-3 space-y-2 rounded-2xl border border-forest/15 p-3">
      <p className="text-sm text-moss">{copy.manual}</p>
      <textarea readOnly value={message} onFocus={(e) => e.currentTarget.select()} aria-label={copy.title}
        className="min-h-32 w-full rounded-xl border border-forest/15 bg-white p-2 text-sm text-forest" />
      <div className="flex flex-wrap gap-3 text-sm text-citrus">
        <button type="button" onClick={copyMessage}>{copied ? copy.copied : copy.copy}</button>
        <a href={links[manualChannel]} onClick={() => track(manualChannel)} target="_blank" rel="noopener noreferrer">{copy.open} · {names[manualChannel]}</a>
      </div>
    </div> : null}
  </section>;
}
