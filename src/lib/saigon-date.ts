/** Asia/Saigon calendar helpers (UTC+7, no DST). */

const TZ = "Asia/Saigon";

export function ymdInSaigon(d: Date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function parseYmd(value: string | null | undefined) {
  const raw = (value || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  return raw;
}

export function startOfDaySaigon(ymd: string) {
  return new Date(`${ymd}T00:00:00+07:00`);
}

export function addDaysYmd(ymd: string, days: number) {
  const base = startOfDaySaigon(ymd);
  base.setUTCDate(base.getUTCDate() + days);
  return ymdInSaigon(base);
}

/** Short day label for board cards: 08.12 */
export function formatDayShort(ymd: string, locale: string) {
  const parsed = parseYmd(ymd);
  if (!parsed) return ymd;
  const [y, m, d] = parsed.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Center nav label: Today / Tomorrow / 9 Dec 2026 */
export function formatDayNavLabel(
  ymd: string,
  todayYmd: string,
  labels: { today: string; tomorrow: string },
  locale: string,
) {
  const tomorrow = addDaysYmd(todayYmd, 1);
  if (ymd === todayYmd) return labels.today;
  if (ymd === tomorrow) return labels.tomorrow;
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}
