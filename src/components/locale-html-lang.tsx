"use client";

import { useEffect } from "react";
import { localeHtmlLang, type Locale } from "@/i18n/config";

/** Keep `<html lang>` in sync with the active storefront locale. */
export function LocaleHtmlLang({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = localeHtmlLang[locale] || locale;
  }, [locale]);
  return null;
}
