export const WORKSHOP_CONTENT_LOCALES = ["en", "vi", "ru", "ko", "zh"] as const;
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
  return { en: "", vi: "", ru: "", ko: "", zh: "" };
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
 * Pick copy for a site locale with fallback: preferred → en → vi → ru → ko → zh.
 */
export function pickLocalized(
  value: unknown,
  preferred: string,
): string {
  const map = asLocalized(value);
  const order = [
    preferred,
    "en",
    "vi",
    "ru",
    "ko",
    "zh",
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

/** Calendar day key for a workshop session (stored as noon UTC for that day). */
export function sessionCalendarDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today in Asia/Ho_Chi_Minh as YYYY-MM-DD. */
export function vietnamTodayCalendarDay(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** True when the session calendar day is before today in Vietnam. */
export function isSessionChronologicallyPast(
  sessionDate: Date,
  now = new Date(),
): boolean {
  return sessionCalendarDay(sessionDate) < vietnamTodayCalendarDay(now);
}

export function lastWorkshopSessionDate(
  sessions: { sessionDate: Date }[],
): Date | null {
  if (!sessions.length) return null;
  return sessions.reduce(
    (max, s) => (s.sessionDate > max ? s.sessionDate : max),
    sessions[0].sessionDate,
  );
}

/**
 * True when every session is before today (VN). Workshops with no sessions
 * stay open until staff set status manually.
 */
export function isWorkshopChronologicallyPast(
  sessions: { sessionDate: Date }[],
  now = new Date(),
): boolean {
  const last = lastWorkshopSessionDate(sessions);
  if (!last) return false;
  return isSessionChronologicallyPast(last, now);
}

/** Start of today's calendar day as used for Prisma sessionDate filters. */
export function vietnamTodaySessionCutoff(now = new Date()): Date {
  return new Date(`${vietnamTodayCalendarDay(now)}T00:00:00.000Z`);
}

export function seatsFor(adults: number, children: number) {
  return Math.max(0, Math.floor(adults) + Math.floor(children));
}
