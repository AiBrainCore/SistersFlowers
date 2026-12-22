"use client";

import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import { IvoryLauncher } from "./IvoryLauncher";

export function IvoryRoot({
  locale,
  dictionary,
}: {
  locale: Locale;
  dictionary: Dictionary;
}) {
  return <IvoryLauncher locale={locale} dictionary={dictionary} />;
}
