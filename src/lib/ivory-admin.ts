import type { IvoryCatalogPayload } from "@/features/ivory/types";

const URL_LINE = /^\s*(https?:\/\/\S+|\/[a-z]{2}\/\S+)\s*$/;

/** Shorten a message for the chat list and drop bare product links. */
export function ivoryPreview(body: string | null | undefined, max = 120) {
  const text = (body || "")
    .split("\n")
    .filter((line) => line.trim() && !URL_LINE.test(line))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function ivoryCatalogPayload(value: unknown): IvoryCatalogPayload | null {
  if (!value || typeof value !== "object") return null;
  const payload = value as Partial<IvoryCatalogPayload>;
  if (payload.kind !== "catalog" || !Array.isArray(payload.exact)) return null;
  return payload as IvoryCatalogPayload;
}

const DATE_LOCALES: Record<string, string> = {
  vi: "vi-VN",
  en: "en-GB",
  ru: "ru-RU",
  ko: "ko-KR",
  zh: "zh-CN",
};

/** Vietnam local time, short form for lists and message bubbles. */
export function ivoryTime(date: Date, locale: string, withDate = true) {
  return new Intl.DateTimeFormat(DATE_LOCALES[locale] || "en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    ...(withDate ? { day: "2-digit", month: "2-digit" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
