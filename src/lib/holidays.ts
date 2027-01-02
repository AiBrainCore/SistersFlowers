import type { Locale } from "@/i18n/config";
import { localeHtmlLang } from "@/i18n/config";
import { CITY_QUERY_SLUGS, DEFAULT_CITY_SLUG, isCityQuerySlug, type CityQuerySlug } from "@/lib/city-slugs";
import { CITY_LOCALE_NAMES } from "@/lib/city-display";

export const HOLIDAY_SLUGS = [
  "tet",
  "valentine",
  "god-of-wealth",
  "lantern-festival",
  "womens-day",
  "white-day",
] as const;
export type HolidaySlug = (typeof HOLIDAY_SLUGS)[number];
export type HolidayTheme = "tet" | "valentine" | "wealth" | "lantern" | "women" | "white";

/** Optional dated message shown on the banner and page. Discounts come from admin promotions. */
export type HolidayOffer = {
  /** Vietnam calendar days, inclusive. */
  from: string;
  until: string;
  city?: CityQuerySlug;
  label: Record<Locale, string>;
};

export type Holiday = {
  slug: HolidaySlug;
  theme: HolidayTheme;
  schedule: { month: number; day: number } | { lunarOffset: number };
  /** Major holidays win a homepage slot when several fall in the same window. */
  major: boolean;
  /** First available product is the cover photo. */
  products: string[];
  fallback: { productTypes: string[]; colors: string[]; category?: string };
  shopQuery: string;
  offer?: HolidayOffer;
};

/** First day of Tết in Vietnam. Extend this table before 2030. */
export const TET_DATES = ["2027-02-06", "2028-01-26", "2029-02-13"];

export const HOLIDAY_BANNER_WINDOW_DAYS = 100;
export const HOLIDAY_BANNER_LIMIT = 4;
export const HOLIDAY_PRODUCT_LIMIT = 20;
export const HOLIDAY_MIN_CURATED = 8;

const SELECTIONS: Record<HolidaySlug, string[]> = {
 "tet": [
  "basket-img-1009",
  "bouquet-img-6710",
  "basket-img-0966",
  "bouquet-img-2912",
  "basket-img-0970",
  "bouquet-img-7378",
  "basket-img-0978",
  "bouquet-img-1315",
  "basket-img-3045",
  "bouquet-img-9505",
  "basket-img-0948",
  "bouquet-img-6202",
  "basket-img-0987",
  "bouquet-img-4645",
  "basket-img-1057",
  "bouquet-img-1293",
  "basket-img-1006",
  "bouquet-img-4174",
  "basket-img-0960",
  "bouquet-img-4499"
 ],
 "valentine": [
  "bouquet-img-2837",
  "bouquet-img-9161",
  "bouquet-img-1127",
  "bouquet-img-0637",
  "bouquet-img-9573",
  "basket-img-8891",
  "bouquet-img-1949",
  "bouquet-img-6300",
  "bouquet-img-1248",
  "bouquet-img-0385",
  "bouquet-img-0831",
  "basket-img-0950",
  "bouquet-img-9163",
  "bouquet-img-4453",
  "bouquet-img-8511",
  "bouquet-img-2885",
  "bouquet-img-1977",
  "bouquet-img-0363",
  "bouquet-img-5985",
  "bouquet-img-3901"
 ],
 "god-of-wealth": [
  "stand-congrats-img-8836",
  "basket-img-1055",
  "stand-congrats-img-9100",
  "basket-img-0952",
  "bouquet-img-4499",
  "stand-congrats-img-8931",
  "basket-img-0987",
  "stand-congrats-img-4776",
  "basket-img-1003",
  "bouquet-img-1061-027",
  "stand-congrats-img-8690",
  "basket-img-1026",
  "stand-congrats-img-8831",
  "basket-img-0975",
  "stand-congrats-img-4745",
  "basket-img-0963",
  "stand-congrats-img-9097",
  "basket-img-0954",
  "bouquet-img-2912",
  "basket-img-5882"
 ],
 "lantern-festival": [
  "bouquet-img-1279",
  "basket-img-0978",
  "bouquet-img-1316",
  "bouquet-img-6793",
  "bouquet-img-1271",
  "basket-img-1009",
  "bouquet-img-1318",
  "bouquet-img-6710",
  "bouquet-img-1326",
  "basket-img-0958",
  "bouquet-img-1309",
  "bouquet-img-0619",
  "bouquet-img-1286",
  "bouquet-img-6026",
  "bouquet-img-1280",
  "bouquet-img-6513",
  "bouquet-img-1282",
  "bouquet-img-5715",
  "bouquet-img-1308",
  "bouquet-img-1306"
 ],
 "womens-day": [
  "bouquet-img-6002",
  "bouquet-img-5102",
  "bouquet-img-5991",
  "bouquet-img-0358",
  "bouquet-img-3198",
  "bouquet-img-1268",
  "bouquet-img-7007",
  "bouquet-img-1320",
  "bouquet-img-1316",
  "bouquet-img-1737",
  "bouquet-img-3469",
  "bouquet-img-1291",
  "bouquet-img-1326",
  "bouquet-img-4505",
  "bouquet-img-1271",
  "bouquet-img-4238",
  "bouquet-img-0241",
  "bouquet-img-7378",
  "bouquet-img-1317",
  "bouquet-img-0018"
 ],
 "white-day": [
  "bouquet-img-6575",
  "bouquet-img-6044",
  "bouquet-img-6555",
  "bouquet-img-8939",
  "bouquet-img-5989",
  "bouquet-img-6682",
  "bouquet-img-8803",
  "bouquet-img-6626",
  "bouquet-img-2351",
  "bouquet-img-6951",
  "bouquet-img-6886",
  "basket-img-0959",
  "bouquet-img-6857",
  "bouquet-img-3469",
  "basket-img-0999",
  "bouquet-img-8219"
 ]
};

export const HOLIDAYS: Holiday[] = [
  {
    slug: "tet", theme: "tet", schedule: { lunarOffset: 0 }, major: true, products: SELECTIONS.tet,
    fallback: { productTypes: ["flower-basket", "bouquet"], colors: ["yellow", "orange", "red"] },
    shopQuery: "color=yellow",
  },
  {
    slug: "valentine", theme: "valentine", schedule: { month: 2, day: 14 }, major: true, products: SELECTIONS.valentine,
    fallback: { productTypes: ["bouquet"], colors: ["red"], category: "romance" },
    shopQuery: "category=romance&color=red",
  },
  {
    slug: "god-of-wealth", theme: "wealth", schedule: { lunarOffset: 9 }, major: false, products: SELECTIONS["god-of-wealth"],
    fallback: { productTypes: ["flower-basket", "stand-congrats"], colors: ["yellow", "red"], category: "congratulations" },
    shopQuery: "category=congratulations",
  },
  {
    slug: "lantern-festival", theme: "lantern", schedule: { lunarOffset: 14 }, major: false, products: SELECTIONS["lantern-festival"],
    fallback: { productTypes: ["bouquet"], colors: ["pink", "red"] },
    shopQuery: "type=bouquet&color=pink",
  },
  {
    slug: "womens-day", theme: "women", schedule: { month: 3, day: 8 }, major: true, products: SELECTIONS["womens-day"],
    fallback: { productTypes: ["bouquet"], colors: ["pink"] },
    shopQuery: "type=bouquet&color=pink",
  },
  {
    slug: "white-day", theme: "white", schedule: { month: 3, day: 14 }, major: false, products: SELECTIONS["white-day"],
    fallback: { productTypes: ["bouquet"], colors: ["white"], category: "romance" },
    shopQuery: "type=bouquet&color=white",
  },
];

export function getHoliday(slug: string): Holiday | undefined {
  return HOLIDAYS.find((holiday) => holiday.slug === slug);
}

/** Staff can lead a holiday page with their own picks by tagging products with this category. */
export function holidayCategorySlug(slug: HolidaySlug) {
  return `holiday-${slug}`;
}

const DAY_MS = 86_400_000;
const VN_OFFSET_MS = 7 * 3_600_000;

function dayNumber(iso: string) {
  return Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
}
function isoDay(day: number) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}
export function vietnamDay(now: Date) {
  return Math.floor((now.getTime() + VN_OFFSET_MS) / DAY_MS);
}

export type HolidayOccurrence = { holiday: Holiday; date: string | null; daysLeft: number | null };

/** The holiday stays current through the whole of its day in Vietnam. */
export function nextOccurrence(holiday: Holiday, now: Date): HolidayOccurrence {
  const today = vietnamDay(now);
  const schedule = holiday.schedule;
  let day: number | undefined;
  if ("lunarOffset" in schedule) {
    day = TET_DATES.map((tet) => dayNumber(tet) + schedule.lunarOffset).find((value) => value >= today);
  } else {
    const year = new Date(today * DAY_MS).getUTCFullYear();
    const at = (y: number) => Math.round(Date.UTC(y, schedule.month - 1, schedule.day) / DAY_MS);
    day = at(year) >= today ? at(year) : at(year + 1);
  }
  return day === undefined
    ? { holiday, date: null, daysLeft: null }
    : { holiday, date: isoDay(day), daysLeft: day - today };
}

export function upcomingHolidays(now: Date): HolidayOccurrence[] {
  return HOLIDAYS.map((holiday) => nextOccurrence(holiday, now)).sort(
    (a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity),
  );
}

export function bannerHolidays(now: Date): HolidayOccurrence[] {
  const inWindow = upcomingHolidays(now).filter(
    (item) => item.daysLeft !== null && item.daysLeft <= HOLIDAY_BANNER_WINDOW_DAYS,
  );
  const ranked = [...inWindow].sort((a, b) => {
    const rank = (item: HolidayOccurrence) => (item.daysLeft! <= 14 ? 0 : item.holiday.major ? 1 : 2);
    return rank(a) - rank(b) || a.daysLeft! - b.daysLeft!;
  });
  return ranked.slice(0, HOLIDAY_BANNER_LIMIT).sort((a, b) => a.daysLeft! - b.daysLeft!);
}

export function activeHolidayOffer(holiday: Holiday, city: CityQuerySlug, locale: Locale, now: Date) {
  const offer = holiday.offer;
  if (!offer || (offer.city && offer.city !== city)) return "";
  const today = isoDay(vietnamDay(now));
  return offer.from <= today && today <= offer.until ? offer.label[locale] : "";
}

export function holidayCity(slug: string | null | undefined): CityQuerySlug {
  return isCityQuerySlug(slug) ? slug : DEFAULT_CITY_SLUG;
}

/** Each city has its own canonical URL; the bare path resolves to the active city (Da Nang by default). */
export function holidayPath(slug: HolidaySlug | null, city: CityQuerySlug) {
  return `/holidays${slug ? `/${slug}` : ""}?city=${city}`;
}

export function holidaySitemapPaths() {
  return CITY_QUERY_SLUGS.flatMap((city) => [null, ...HOLIDAY_SLUGS].map((slug) => holidayPath(slug, city)));
}

export function isHolidayPath(path: string) {
  if (path === "/holidays") return true;
  return path.startsWith("/holidays/") && Boolean(getHoliday(path.slice("/holidays/".length)));
}

export function formatHolidayDate(iso: string, locale: Locale, withYear = true) {
  const text = new Intl.DateTimeFormat(locale === "en" ? "en-GB" : localeHtmlLang[locale], {
    day: "numeric", month: "long", ...(withYear ? { year: "numeric" as const } : {}), timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`));
  return text.replace(/\s?г\.$/, "");
}

const RU_LOCATIVE: Record<CityQuerySlug, string> = { danang: "Дананге", dalat: "Далате" };

export function fillHolidayCopy(text: string, locale: Locale, city: CityQuerySlug, values: Record<string, string> = {}) {
  const all: Record<string, string> = {
    city: CITY_LOCALE_NAMES[city]![locale]!,
    inCity: RU_LOCATIVE[city],
    ...values,
  };
  return text.replace(/\{(\w+)\}/g, (match, key: string) => all[key] ?? match);
}

const CITY_MENTION: Record<CityQuerySlug, RegExp> = {
  danang: /đà nẵng|da ?nang|дананг|다낭|岘港/i,
  dalat: /đà lạt|da ?lat|далат|달랏|다랏|大叻/i,
};

/** Catalog text that names the other city must not leak into this city's page. */
export function citySafeText(text: string | undefined, city: CityQuerySlug, fallback: string) {
  const clean = text?.trim() ?? "";
  const other = city === "danang" ? "dalat" : "danang";
  return !clean || CITY_MENTION[other].test(clean) ? fallback : clean;
}

/** Distinguish repeated catalog alts on one page with the product code. */
export function uniqueAlts(items: { alt: string; code: string }[]) {
  const counts = new Map<string, number>();
  for (const { alt } of items) counts.set(alt.toLowerCase(), (counts.get(alt.toLowerCase()) ?? 0) + 1);
  return items.map(({ alt, code }) => (counts.get(alt.toLowerCase())! > 1 ? `${alt} (${code})` : alt));
}

export type HolidayPriceSummary = { price: number; compareAt: number | null; maxPercentOff: number };

/** Lowest price on the page, mirroring what the product cards show. */
export function summarizeHolidayPrices(prices: { list: number; price: number }[]): HolidayPriceSummary | null {
  const valid = prices.filter((item) => item.price > 0);
  if (!valid.length) return null;
  const lowest = valid.reduce((min, item) => (item.price < min.price ? item : min));
  const maxPercentOff = Math.max(0, ...valid.map((item) =>
    item.list > item.price ? Math.max(1, Math.round(((item.list - item.price) / item.list) * 100)) : 0));
  return { price: lowest.price, compareAt: lowest.list > lowest.price ? lowest.list : null, maxPercentOff };
}

/** Staff picks first, then the curated order; fallback only tops up a thin selection. */
export function orderHolidayProducts<T extends { slug: string }>(
  holiday: Holiday, staffPicks: T[], curated: T[], fallback: T[] = [],
): T[] {
  const bySlug = new Map(curated.map((item) => [item.slug, item]));
  const seen = new Set<string>();
  const out: T[] = [];
  const add = (item: T | undefined) => {
    if (!item || seen.has(item.slug) || out.length >= HOLIDAY_PRODUCT_LIMIT) return;
    seen.add(item.slug);
    out.push(item);
  };
  staffPicks.forEach(add);
  holiday.products.forEach((slug) => add(bySlug.get(slug)));
  if (out.length < HOLIDAY_MIN_CURATED) fallback.forEach(add);
  return out;
}
