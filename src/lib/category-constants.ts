import type { Locale } from "@/i18n/config";
import { pickLocaleText, type LocaleText } from "@/lib/locale-text";

export type CategoryPublic = {
  id: string;
  slug: string;
  nameEn: string;
  nameVi: string;
  sortOrder: number;
  productCount?: number;
};

/**
 * Category table is still EN/VI only — storefront RU/KO/ZH labels live here
 * so homepage / nav / chips match the active locale without a schema migration.
 */
export const CATEGORY_LOCALE_NAMES: Record<string, LocaleText> = {
  christmas: {
    en: "Christmas",
    vi: "Giáng sinh",
    ru: "Рождество",
    ko: "크리스마스",
    zh: "圣诞",
  },
  birthday: {
    en: "Birthday",
    vi: "Sinh nhật",
    ru: "День рождения",
    ko: "생일",
    zh: "生日",
  },
  romance: {
    en: "Romance",
    vi: "Lãng mạn",
    ru: "Романтика",
    ko: "로맨스",
    zh: "浪漫",
  },
  anniversary: {
    en: "Anniversary",
    vi: "Kỷ niệm",
    ru: "Годовщина",
    ko: "기념일",
    zh: "周年纪念",
  },
  wedding: {
    en: "Wedding",
    vi: "Cưới hỏi",
    ru: "Свадьба",
    ko: "결혼식",
    zh: "婚礼",
  },
  graduation: {
    en: "Graduation",
    vi: "Tốt nghiệp",
    ru: "Выпускной",
    ko: "졸업",
    zh: "毕业",
  },
  congratulations: {
    en: "Congratulations",
    vi: "Chúc mừng",
    ru: "Поздравления",
    ko: "축하",
    zh: "祝贺",
  },
  condolences: {
    en: "Condolences",
    vi: "Chia buồn",
    ru: "Соболезнования",
    ko: "근조",
    zh: "吊唁",
  },
  hotel: {
    en: "Hotel gifts",
    vi: "Khách sạn",
    ru: "Для отеля",
    ko: "호텔 선물",
    zh: "酒店礼品",
  },
  everyday: {
    en: "Everyday",
    vi: "Hàng ngày",
    ru: "На каждый день",
    ko: "일상",
    zh: "日常",
  },
  premium: {
    en: "Premium",
    vi: "Cao cấp",
    ru: "Премиум",
    ko: "프리미엄",
    zh: "高端",
  },
};

export function categoryDisplayName(
  category: { slug: string; nameEn: string; nameVi: string },
  locale: Locale,
): string {
  const mapped = CATEGORY_LOCALE_NAMES[category.slug];
  if (mapped) return pickLocaleText(mapped, locale);
  return pickLocaleText(
    { en: category.nameEn, vi: category.nameVi },
    locale,
  );
}

/** Occasions dropdown — stable IA on every page (no Premium / Hotel gifts / All flowers). */
export const OCCASION_NAV_SLUGS = [
  "christmas",
  "birthday",
  "romance",
  "congratulations",
  "anniversary",
  "graduation",
  "wedding",
  "condolences",
  "everyday",
] as const;

/** Shop chip row — primary occasions + All. */
export const SHOP_OCCASION_CHIP_SLUGS = [
  "christmas",
  "birthday",
  "romance",
  "congratulations",
  "anniversary",
  "graduation",
  "wedding",
  "condolences",
  "everyday",
] as const;

/** @deprecated use SHOP_OCCASION_CHIP_SLUGS / OCCASION_NAV_SLUGS */
export const FEATURED_CATEGORY_SLUGS = SHOP_OCCASION_CHIP_SLUGS;
