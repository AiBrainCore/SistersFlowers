import { STUDIO_CONTACTS, studioZaloUrl } from "./studio-contacts";
import { prisma } from "./db";
export type ContactSettings = {
  citySlug: string; zaloUrl: string; messengerUrl: string; whatsappDigits: string; phoneDigits: string;
};
export function defaultContactSettings(city: string): ContactSettings {
  const studio = STUDIO_CONTACTS.find((s) => s.slug === city) ?? STUDIO_CONTACTS[0]!;
  return { citySlug: studio.slug, zaloUrl: studioZaloUrl(studio), messengerUrl: studio.socials.messenger,
    whatsappDigits: studio.primaryDigits, phoneDigits: studio.primaryDigits };
}
export function validContactSettings(s: ContactSettings) {
  if (!STUDIO_CONTACTS.some((c) => c.slug === s.citySlug)) return false;
  if (!/^84[0-9]{9,10}$/.test(s.whatsappDigits) || !/^84[0-9]{9,10}$/.test(s.phoneDigits)) return false;
  function validUrl(raw: string, hosts: string[]) {
    try {
      const u = new URL(raw);
      return u.protocol === "https:" && hosts.includes(u.hostname) && !u.username && !u.password && !u.port && u.pathname.length > 1;
    } catch { return false; }
  }
  return validUrl(s.zaloUrl, ["zalo.me", "www.zalo.me"]) && validUrl(s.messengerUrl, ["m.me"]);
}
export async function getContactSettings(city: string) {
  const fallback = defaultContactSettings(city);
  const saved = await prisma.productContactSettings.findUnique({ where: { citySlug: fallback.citySlug } });
  return saved && validContactSettings(saved) ? saved : fallback;
}
