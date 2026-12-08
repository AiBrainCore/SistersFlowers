import { prisma } from "@/lib/db";
import type { Locale } from "@/i18n/config";
import {
  localeTextFromColumns,
  pickLocaleText,
  type LocaleText,
} from "@/lib/locale-text";
import { slugify } from "@/lib/products";

export const JOURNAL_KINDS = [
  "tip",
  "story",
  "news",
  "partnership",
] as const;
export type JournalKind = (typeof JOURNAL_KINDS)[number];

export const JOURNAL_CITY_SCOPES = ["both", "danang", "dalat"] as const;
export type JournalCityScope = (typeof JOURNAL_CITY_SCOPES)[number];

export type JournalPostPublic = {
  id: string;
  slug: string;
  kind: JournalKind;
  cityScope: JournalCityScope;
  titleEn: string;
  titleVi: string;
  titleRu: string;
  titleKo: string;
  titleZh: string;
  excerptEn: string;
  excerptVi: string;
  excerptRu: string;
  excerptKo: string;
  excerptZh: string;
  bodyEn: string;
  bodyVi: string;
  bodyRu: string;
  bodyKo: string;
  bodyZh: string;
  coverImage: string | null;
  coverAltEn: string;
  coverAltVi: string;
  coverAltRu: string;
  coverAltKo: string;
  coverAltZh: string;
  seoTitleEn: string;
  seoTitleVi: string;
  seoTitleRu: string;
  seoTitleKo: string;
  seoTitleZh: string;
  seoDescriptionEn: string;
  seoDescriptionVi: string;
  seoDescriptionRu: string;
  seoDescriptionKo: string;
  seoDescriptionZh: string;
  published: boolean;
  publishedAt: Date | null;
  sortOrder: number;
  updatedAt: Date;
};

function asKind(value: string): JournalKind {
  return JOURNAL_KINDS.includes(value as JournalKind)
    ? (value as JournalKind)
    : "tip";
}

function asScope(value: string): JournalCityScope {
  return JOURNAL_CITY_SCOPES.includes(value as JournalCityScope)
    ? (value as JournalCityScope)
    : "both";
}

function toPublic(row: {
  id: string;
  slug: string;
  kind: string;
  cityScope: string;
  titleEn: string;
  titleVi: string;
  titleRu?: string | null;
  titleKo?: string | null;
  titleZh?: string | null;
  excerptEn: string;
  excerptVi: string;
  excerptRu?: string | null;
  excerptKo?: string | null;
  excerptZh?: string | null;
  bodyEn: string;
  bodyVi: string;
  bodyRu?: string | null;
  bodyKo?: string | null;
  bodyZh?: string | null;
  coverImage: string | null;
  coverAltEn?: string | null;
  coverAltVi?: string | null;
  coverAltRu?: string | null;
  coverAltKo?: string | null;
  coverAltZh?: string | null;
  seoTitleEn?: string | null;
  seoTitleVi?: string | null;
  seoTitleRu?: string | null;
  seoTitleKo?: string | null;
  seoTitleZh?: string | null;
  seoDescriptionEn?: string | null;
  seoDescriptionVi?: string | null;
  seoDescriptionRu?: string | null;
  seoDescriptionKo?: string | null;
  seoDescriptionZh?: string | null;
  published: boolean;
  publishedAt: Date | null;
  sortOrder: number;
  updatedAt: Date;
}): JournalPostPublic {
  return {
    id: row.id,
    slug: row.slug,
    kind: asKind(row.kind),
    cityScope: asScope(row.cityScope),
    titleEn: row.titleEn,
    titleVi: row.titleVi,
    titleRu: row.titleRu || "",
    titleKo: row.titleKo || "",
    titleZh: row.titleZh || "",
    excerptEn: row.excerptEn,
    excerptVi: row.excerptVi,
    excerptRu: row.excerptRu || "",
    excerptKo: row.excerptKo || "",
    excerptZh: row.excerptZh || "",
    bodyEn: row.bodyEn,
    bodyVi: row.bodyVi,
    bodyRu: row.bodyRu || "",
    bodyKo: row.bodyKo || "",
    bodyZh: row.bodyZh || "",
    coverImage: row.coverImage,
    coverAltEn: row.coverAltEn || "",
    coverAltVi: row.coverAltVi || "",
    coverAltRu: row.coverAltRu || "",
    coverAltKo: row.coverAltKo || "",
    coverAltZh: row.coverAltZh || "",
    seoTitleEn: row.seoTitleEn || "",
    seoTitleVi: row.seoTitleVi || "",
    seoTitleRu: row.seoTitleRu || "",
    seoTitleKo: row.seoTitleKo || "",
    seoTitleZh: row.seoTitleZh || "",
    seoDescriptionEn: row.seoDescriptionEn || "",
    seoDescriptionVi: row.seoDescriptionVi || "",
    seoDescriptionRu: row.seoDescriptionRu || "",
    seoDescriptionKo: row.seoDescriptionKo || "",
    seoDescriptionZh: row.seoDescriptionZh || "",
    published: row.published,
    publishedAt: row.publishedAt,
    sortOrder: row.sortOrder,
    updatedAt: row.updatedAt,
  };
}

function mapFromPost(
  post: JournalPostPublic,
  field: "title" | "excerpt" | "body" | "coverAlt" | "seoTitle" | "seoDescription",
): LocaleText {
  return localeTextFromColumns({
    en: post[`${field}En` as keyof JournalPostPublic] as string,
    vi: post[`${field}Vi` as keyof JournalPostPublic] as string,
    ru: post[`${field}Ru` as keyof JournalPostPublic] as string,
    ko: post[`${field}Ko` as keyof JournalPostPublic] as string,
    zh: post[`${field}Zh` as keyof JournalPostPublic] as string,
  });
}

export function journalTitle(post: JournalPostPublic, locale: Locale) {
  return pickLocaleText(mapFromPost(post, "title"), locale);
}

export function journalExcerpt(post: JournalPostPublic, locale: Locale) {
  return pickLocaleText(mapFromPost(post, "excerpt"), locale);
}

export function journalBody(post: JournalPostPublic, locale: Locale) {
  return pickLocaleText(mapFromPost(post, "body"), locale);
}

export function journalCoverAlt(post: JournalPostPublic, locale: Locale) {
  return pickLocaleText(mapFromPost(post, "coverAlt"), locale);
}

export function journalSeoTitle(post: JournalPostPublic, locale: Locale) {
  return (
    pickLocaleText(mapFromPost(post, "seoTitle"), locale).trim() ||
    journalTitle(post, locale)
  );
}

export function journalSeoDescription(post: JournalPostPublic, locale: Locale) {
  return (
    pickLocaleText(mapFromPost(post, "seoDescription"), locale).trim() ||
    journalExcerpt(post, locale)
  );
}

export async function listAllJournalPosts(): Promise<JournalPostPublic[]> {
  const rows = await prisma.journalPost.findMany({
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(toPublic);
}

export async function listPublishedJournalPosts(): Promise<JournalPostPublic[]> {
  const rows = await prisma.journalPost.findMany({
    where: { published: true },
    orderBy: [{ publishedAt: "desc" }, { sortOrder: "asc" }],
  });
  return rows.map(toPublic);
}

export async function getJournalPostBySlug(
  slug: string,
  opts?: { includeDraft?: boolean },
): Promise<JournalPostPublic | null> {
  const row = await prisma.journalPost.findUnique({ where: { slug } });
  if (!row) return null;
  if (!opts?.includeDraft && !row.published) return null;
  return toPublic(row);
}

/** Admin editor — load by primary key (drafts included). */
export async function getJournalPostById(
  id: string,
): Promise<JournalPostPublic | null> {
  const row = await prisma.journalPost.findUnique({ where: { id } });
  if (!row) return null;
  return toPublic(row);
}

export function makeJournalSlug(title: string) {
  return slugify(title) || `journal-${Date.now().toString(36)}`;
}
