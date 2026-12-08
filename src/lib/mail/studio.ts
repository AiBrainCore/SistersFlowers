import type { Locale } from "@/i18n/config";
import {
  STUDIO_CONTACTS,
  studioMapsUrl,
  studioZaloUrl,
  type StudioContact,
} from "@/lib/studio-contacts";

export type MailCitySlug = "dalat" | "danang";

export function normalizeMailCity(citySlug?: string | null): MailCitySlug | null {
  const slug = (citySlug || "").toLowerCase().trim();
  if (slug === "dalat" || slug === "da-lat" || slug === "da lat") return "dalat";
  if (slug === "danang" || slug === "da-nang" || slug === "da nang") return "danang";
  return null;
}

export function studioContactForCity(
  citySlug?: string | null,
): StudioContact | null {
  const normalized = normalizeMailCity(citySlug);
  if (!normalized) return null;
  return STUDIO_CONTACTS.find((s) => s.slug === normalized) || null;
}

export function cityLabel(citySlug?: string | null, locale: Locale = "en") {
  const studio = studioContactForCity(citySlug);
  if (!studio) return null;
  return locale === "vi" ? studio.nameVi : studio.nameEn;
}

/** Inbox subject marker so staff can sort Da Lat vs Da Nang at a glance (VI). */
export function citySubjectTag(citySlug?: string | null) {
  const label = cityLabel(citySlug, "vi");
  if (!label) return null;
  // e.g. [Chi nhánh: Đà Lạt] — clear even when both cities share info@
  return `[Chi nhánh: ${label}]`;
}

export function studioAddress(
  studio: StudioContact,
  locale: Locale = "en",
) {
  return locale === "vi" ? studio.addressVi : studio.addressEn;
}

export function studioPhoneLine(studio: StudioContact) {
  return studio.phones.map((p) => p.display).join(" · ");
}

export function studioWhatsAppUrl(studio: StudioContact) {
  const digits = studio.primaryDigits || studio.phones[0]?.digits;
  return digits ? `https://wa.me/${digits}` : "https://wa.me/84327453536";
}

export function studioMapsLink(studio: StudioContact, _locale: Locale = "en") {
  return studioMapsUrl(studio);
}

/** Brand socials — city-aware TikTok/Facebook when studio is known. */
export function mailSocialLinks(citySlug?: string | null) {
  const studio = studioContactForCity(citySlug);
  const whatsapp =
    process.env.MAIL_SOCIAL_WHATSAPP?.trim() ||
    (studio ? studioWhatsAppUrl(studio) : "https://wa.me/84327453536");
  return [
    {
      key: "tiktok",
      label: "TikTok",
      href:
        process.env.MAIL_SOCIAL_TIKTOK?.trim() ||
        studio?.socials.tiktok ||
        "https://www.tiktok.com/@sistersflower.danang",
      cid: "sf-social-tiktok",
      path: "/brand/social/tiktok.png",
    },
    {
      key: "facebook",
      label: "Facebook",
      href:
        process.env.MAIL_SOCIAL_FACEBOOK?.trim() ||
        studio?.socials.facebook ||
        "https://www.facebook.com/sistersflowers.Danang",
      cid: "sf-social-facebook",
      path: "/brand/social/facebook.png",
    },
    {
      key: "instagram",
      label: "Instagram",
      href:
        process.env.MAIL_SOCIAL_INSTAGRAM?.trim() ||
        "https://www.instagram.com/sistersflowers.vn/",
      cid: "sf-social-instagram",
      path: "/brand/social/instagram.png",
    },
    {
      key: "whatsapp",
      label: "WhatsApp",
      href: whatsapp,
      cid: "sf-social-whatsapp",
      path: "/brand/social/whatsapp.png",
    },
    {
      key: "zalo",
      label: "Zalo",
      href:
        process.env.MAIL_SOCIAL_ZALO?.trim() ||
        (studio ? studioZaloUrl(studio) : "https://zalo.me/84327453536"),
      cid: "sf-social-zalo",
      path: "/brand/social/zalo.png",
    },
  ] as const;
}
