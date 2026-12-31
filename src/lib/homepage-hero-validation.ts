import { isLocale, locales, type Locale } from "@/i18n/config";
import {
  HOME_HERO_TEMPLATES,
  type HomeHeroCampaign,
  type HomeHeroCopy,
  type HomeHeroTemplate,
} from "@/lib/homepage-hero";

export const HOME_HERO_CITIES = ["all", "danang", "dalat"] as const;
export const HOME_HERO_COPY_FIELDS = ["kicker", "title", "body", "cta", "imageAlt"] as const;
export const HOME_HERO_REQUIRED_COPY_FIELDS = ["title", "cta", "imageAlt"] as const;
export const HOME_HERO_COPY_MAX: Record<keyof HomeHeroCopy, number> = {
  kicker: 80, title: 120, body: 320, cta: 55, imageAlt: 180,
};
export const HOME_HERO_NAME_MAX = 100;
export const HOME_HERO_HREF_MAX = 500;
export const HOME_HERO_POSITION_MAX = 9999;
// Both files are allowed in one request under the configured 20 MB action limit.
export const HOME_HERO_IMAGE_MAX = 8 * 1024 * 1024;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const TRACKING_PARAM = /^(?:utm_.+|ai_.+|gclid|dclid|gbraid|wbraid|fbclid|msclkid|ttclid|srsltid|_ga)$/i;

export type HomeHeroIssue = {
  code: "templateInvalid" | "campaignInvalid" | "hrefInvalid" | "scheduleInvalid" |
    "copyInvalid" | "imageRequired" | "imageInvalid" | "storageFailed" | "saveFailed" | "notFound";
  locale?: Locale;
  field?: keyof HomeHeroCopy;
};

type CampaignFormResult =
  | { data: Pick<HomeHeroCampaign, "name" | "city" | "position" | "href" | "active" | "copy"> &
    { startsAt: Date | null; endsAt: Date | null }; issue?: never }
  | { data?: never; issue: HomeHeroIssue };

export function isHomeHeroTemplate(value: string): value is HomeHeroTemplate {
  return HOME_HERO_TEMPLATES.some((template) => template === value);
}

export function isHomeHeroCity(value: string): value is HomeHeroCampaign["city"] {
  return HOME_HERO_CITIES.some((city) => city === value);
}

export function homeHeroFormText(form: FormData, key: string) {
  const entry = form.get(key);
  return typeof entry === "string" ? entry.trim() : "";
}

/** Accept a storefront path relative to the locale root, with filters/anchors but no tracking. */
export function homeHeroCtaPath(raw: string): string | null {
  const path = raw.trim();
  if (path.length > HOME_HERO_HREF_MAX || !path.startsWith("/") || path.startsWith("//")) return null;
  if (/[\s\\\u0000-\u001f\u007f]/u.test(path)) return null;

  try {
    const url = new URL(path, "https://hero.invalid");
    const rawPath = path.split(/[?#]/, 1)[0]!;
    if (url.origin !== "https://hero.invalid" || /%2f|%5c/i.test(rawPath)) return null;
    const decoded = decodeURIComponent(rawPath);
    if (/[\u0000-\u001f\u007f\\]/u.test(decoded) || decoded.includes("//")) return null;
    const segments = decoded.split("/");
    if (segments.some((segment) => segment === "." || segment === "..")) return null;
    const first = segments[1]?.toLowerCase() || "";
    if (isLocale(first) || ["admin", "api", "_next"].includes(first)) return null;
    if ([...url.searchParams.keys()].some((key) => TRACKING_PARAM.test(key))) return null;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

/** Invalid input gives undefined; a blank limit gives null. */
export function parseHomeHeroVietnamDate(value: string): Date | null | undefined {
  if (!value) return null;
  if (!/^[1-9]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return undefined;
  const full = value.length === 16 ? `${value}:00` : value;
  const date = new Date(`${full}+07:00`);
  if (!Number.isFinite(date.getTime())) return undefined;
  const vietnam = new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 19);
  return vietnam === full ? date : undefined;
}

export function homeHeroVietnamInput(iso: string) {
  return iso ? new Date(Date.parse(iso) + VN_OFFSET_MS).toISOString().slice(0, 19) : "";
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

export function parseHomeHeroCopy(input: unknown):
  { copy: Record<Locale, HomeHeroCopy> } | { issue: HomeHeroIssue } {
  if (!isRecord(input)) return { issue: { code: "copyInvalid" } };
  const copy = {} as Record<Locale, HomeHeroCopy>;
  for (const locale of locales) {
    const entry = input[locale];
    if (!isRecord(entry)) return { issue: { code: "copyInvalid", locale } };
    const fields = {} as HomeHeroCopy;
    for (const field of HOME_HERO_COPY_FIELDS) {
      const raw = entry[field];
      const value = typeof raw === "string" ? raw.trim() : null;
      const required = HOME_HERO_REQUIRED_COPY_FIELDS.some((key) => key === field);
      if (value === null || (required && !value) || value.length > HOME_HERO_COPY_MAX[field]) {
        return { issue: { code: "copyInvalid", locale, field } };
      }
      fields[field] = value;
    }
    copy[locale] = fields;
  }
  return { copy };
}

export function parseHomeHeroCampaignForm(form: FormData): CampaignFormResult {
  const name = homeHeroFormText(form, "name");
  const city = homeHeroFormText(form, "city");
  const order = homeHeroFormText(form, "position");
  const position = Number(order);
  if (!name || name.length > HOME_HERO_NAME_MAX || !isHomeHeroCity(city) ||
      !/^\d{1,4}$/.test(order) || position > HOME_HERO_POSITION_MAX) {
    return { issue: { code: "campaignInvalid" } };
  }
  const href = homeHeroCtaPath(homeHeroFormText(form, "href"));
  if (!href) return { issue: { code: "hrefInvalid" } };
  const startsAt = parseHomeHeroVietnamDate(homeHeroFormText(form, "startsAt"));
  const endsAt = parseHomeHeroVietnamDate(homeHeroFormText(form, "endsAt"));
  if (startsAt === undefined || endsAt === undefined || (startsAt && endsAt && startsAt >= endsAt)) {
    return { issue: { code: "scheduleInvalid" } };
  }
  const localized = parseHomeHeroCopy(Object.fromEntries(locales.map((locale) => [locale,
    Object.fromEntries(HOME_HERO_COPY_FIELDS.map((field) => [field, homeHeroFormText(form, `${locale}.${field}`)])),
  ])));
  if ("issue" in localized) return localized;
  return { data: { name, city, position, href, startsAt, endsAt, active: form.has("active"), copy: localized.copy } };
}
