"use client";

import type { Locale } from "@/i18n/config";
import { useLocation } from "@/context/location-context";
import {
  STUDIO_CONTACTS,
  studioWhatsAppDigits,
  studioZaloUrl,
} from "@/lib/studio-contacts";

export function FooterStudioChat({
  locale,
  zaloLabel,
  whatsappLabel,
}: {
  locale: Locale;
  zaloLabel: string;
  whatsappLabel: string;
}) {
  const { activeCity } = useLocation();
  const studio =
    STUDIO_CONTACTS.find((row) => row.slug === activeCity.slug) ||
    STUDIO_CONTACTS[0]!;
  const studioName = locale === "vi" ? studio.nameVi : studio.nameEn;

  return (
    <div className="mt-4 flex flex-wrap gap-2">
      <a
        href={studioZaloUrl(studio)}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center rounded-full border border-forest/15 px-4 text-sm text-forest"
      >
        {zaloLabel} · {studioName}
      </a>
      <a
        href={`https://wa.me/${studioWhatsAppDigits(studio)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-11 items-center rounded-full border border-forest/15 px-4 text-sm text-forest"
      >
        {whatsappLabel} · {studioName}
      </a>
    </div>
  );
}
