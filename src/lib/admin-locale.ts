import { cookies } from "next/headers";
import { cache } from "react";
import {
  adminLocales,
  getAdminDictionary,
  type AdminDictionary,
  type AdminLocale,
} from "@/i18n/admin-dictionaries";

export const ADMIN_LOCALE_COOKIE = "sf_admin_lang";

export function isAdminLocale(value: string): value is AdminLocale {
  return (adminLocales as readonly string[]).includes(value);
}

export const getAdminLocale = cache(async (): Promise<AdminLocale> => {
  const jar = await cookies();
  const raw = jar.get(ADMIN_LOCALE_COOKIE)?.value || "";
  return isAdminLocale(raw) ? raw : "en";
});

/** Per-request memo — shell + page both call getAdminT. */
export const getAdminT = cache(async (): Promise<{
  locale: AdminLocale;
  t: AdminDictionary;
}> => {
  const locale = await getAdminLocale();
  return { locale, t: getAdminDictionary(locale) };
});
