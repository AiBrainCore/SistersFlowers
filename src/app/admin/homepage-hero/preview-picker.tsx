"use client";

import { useEffect, useRef, useState } from "react";
import { localeNativeLabels, locales, type Locale } from "@/i18n/config";
import type { AdminDictionary } from "@/i18n/admin-dictionaries";
import { HOME_HERO_TEMPLATES, type HomeHeroTemplate } from "@/lib/homepage-hero";
import styles from "./hero-admin.module.css";

type PreviewCampaign = { id: string; name: string; revision: string };

export function PreviewPicker({
  campaigns, initialCampaign, initialTemplate, initialLocale, c,
}: {
  campaigns: PreviewCampaign[];
  initialCampaign: string;
  initialTemplate: HomeHeroTemplate;
  initialLocale: Locale;
  c: AdminDictionary["homeHero"];
}) {
  const [pickedCampaign, setCampaign] = useState(initialCampaign);
  const [pickedTemplate, setTemplate] = useState<HomeHeroTemplate | null>(null);
  const [locale, setLocale] = useState(initialLocale);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [availableWidth, setAvailableWidth] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const campaign = campaigns.find(({ id }) => id === pickedCampaign) ?? campaigns[0];
  const hasPreview = Boolean(campaign);
  const template = pickedTemplate ?? initialTemplate;
  const width = device === "desktop" ? 1280 : 390;
  const height = device === "desktop" ? 740 : 780;
  const scale = availableWidth ? Math.min(1, availableWidth / width) : 1;

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasPreview]);

  return (
    <section className={`admin-card ${styles.card}`}>
      <h2>{c.preview}</h2>
      {campaign ? <>
        <p className={styles.hint}>{c.previewHint}</p>
        <div className={styles.fields}>
          <label className="admin-field">
            <span>{c.campaigns}</span>
            <select value={campaign.id} onChange={(event) => setCampaign(event.target.value)}>
              {campaigns.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>{c.template}</span>
            <select value={template} onChange={(event) => setTemplate(event.target.value as HomeHeroTemplate)}>
              {HOME_HERO_TEMPLATES.map((item) => <option key={item} value={item}>{c.templates[item]}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>{c.previewLocale}</span>
            <select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>
              {locales.map((item) => <option key={item} value={item}>{localeNativeLabels[item]}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>{c.viewport}</span>
            <select value={device} onChange={(event) => setDevice(event.target.value as typeof device)}>
              <option value="desktop">{c.desktop}</option>
              <option value="mobile">{c.mobile}</option>
            </select>
          </label>
        </div>
        <div className={styles.viewport} ref={viewport}>
          <div className={styles.frame} style={{ width: width * scale, height: height * scale }}>
            <iframe
              key={campaign.revision}
              title={`${c.preview} · ${c[device]}`}
              loading="lazy"
              src={`/admin/homepage-hero/preview?${new URLSearchParams({ id: campaign.id, template, locale })}`}
              width={width}
              height={height}
              style={{ transform: `scale(${scale})` }}
            />
          </div>
        </div>
      </> : <p>{c.previewEmpty}</p>}
    </section>
  );
}
