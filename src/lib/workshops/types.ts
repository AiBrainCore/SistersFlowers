export const WORKSHOP_CONTENT_LOCALES = ["en", "vi", "ru", "ko"] as const;
export type WorkshopContentLocale = (typeof WORKSHOP_CONTENT_LOCALES)[number];

export type LocalizedString = Partial<Record<WorkshopContentLocale, string>>;

export const WORKSHOP_STATUSES = [
  "draft",
  "open",
  "sold_out",
  "closed",
  "past",
  "hidden",
  "archived",
] as const;
export type WorkshopStatus = (typeof WORKSHOP_STATUSES)[number];

/** Statuses visible on the public site (list + detail). */
export const PUBLIC_WORKSHOP_STATUSES: WorkshopStatus[] = [
  "open",
  "sold_out",
  "closed",
  "past",
  "archived",
];

export const UPCOMING_WORKSHOP_STATUSES: WorkshopStatus[] = [
  "open",
  "sold_out",
  "closed",
];

export const ARCHIVE_WORKSHOP_STATUSES: WorkshopStatus[] = ["past", "archived"];

export const HOLD_MINUTES = 15;

export function emptyLocalized(): LocalizedString {
  return { en: "", vi: "", ru: "", ko: "" };
}

export function asLocalized(value: unknown): LocalizedString {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return emptyLocalized();
  }
  const out = emptyLocalized();
  const raw = value as Record<string, unknown>;
  for (const loc of WORKSHOP_CONTENT_LOCALES) {
    const v = raw[loc];
    if (typeof v === "string") out[loc] = v;
  }
  return out;
}

/**
 * Pick copy for a site locale (vi|en) with fallback: preferred → en → vi → first non-empty.
 * RU/KO content is edited in admin and used when site locale expands or via explicit contentLocale.
 */
export function pickLocalized(
  value: unknown,
  preferred: string,
): string {
  const map = asLocalized(value);
  const order = [
    preferred,
    preferred === "vi" ? "en" : "vi",
    "en",
    "vi",
    "ru",
    "ko",
  ];
  for (const key of order) {
    const text = map[key as WorkshopContentLocale]?.trim();
    if (text) return text;
  }
  return "";
}

export function isWorkshopStatus(value: string): value is WorkshopStatus {
  return (WORKSHOP_STATUSES as readonly string[]).includes(value);
}

export function isPublicWorkshopStatus(status: string) {
  return (PUBLIC_WORKSHOP_STATUSES as readonly string[]).includes(status);
}

export function seatsFor(adults: number, children: number) {
  return Math.max(0, Math.floor(adults) + Math.floor(children));
}
