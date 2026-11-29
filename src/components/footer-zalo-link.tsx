"use client";

import { useLocation } from "@/context/location-context";
import {
  STUDIO_CONTACTS,
  studioPrimaryPhone,
  studioZaloUrl,
} from "@/lib/studio-contacts";

/** Footer Zalo link — number follows the header city (Da Lat / Da Nang). */
export function FooterZaloLink({ zaloLabel }: { zaloLabel: string }) {
  const { activeCity } = useLocation();
  const studio =
    STUDIO_CONTACTS.find((s) => s.slug === activeCity.slug) ||
    STUDIO_CONTACTS[0]!;
  const phone = studioPrimaryPhone(studio);
  const href = studioZaloUrl(studio);
  const label = `${zaloLabel} ${phone.display}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="min-h-10 inline-flex items-center text-sm text-forest/80 transition hover:text-citrus"
    >
      {label}
    </a>
  );
}
