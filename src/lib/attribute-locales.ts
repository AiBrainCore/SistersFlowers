import type { Locale } from "@/i18n/config";
import { pickLocaleText, type LocaleText } from "@/lib/locale-text";

/**
 * CatalogAttribute rows are EN/VI only in the DB. Shop filters for RU/KO/ZH
 * use these endonyms keyed by slug so Pink/Rose/etc. are not left in English.
 */
export const ATTRIBUTE_LOCALE_NAMES: Record<string, LocaleText> = {
  // Colors
  pink: { en: "Pink", vi: "Hồng", ru: "Розовый", ko: "핑크", zh: "粉色" },
  red: { en: "Red", vi: "Đỏ", ru: "Красный", ko: "레드", zh: "红色" },
  white: { en: "White", vi: "Trắng", ru: "Белый", ko: "화이트", zh: "白色" },
  yellow: { en: "Yellow", vi: "Vàng", ru: "Жёлтый", ko: "옐로", zh: "黄色" },
  orange: { en: "Orange", vi: "Cam", ru: "Оранжевый", ko: "오렌지", zh: "橙色" },
  purple: { en: "Purple", vi: "Tím", ru: "Фиолетовый", ko: "퍼플", zh: "紫色" },
  blue: { en: "Blue", vi: "Xanh dương", ru: "Синий", ko: "블루", zh: "蓝色" },
  pastel: { en: "Pastel", vi: "Pastel", ru: "Пастель", ko: "파스텔", zh: "柔彩" },
  cream: { en: "Cream", vi: "Kem", ru: "Кремовый", ko: "크림", zh: "奶油色" },
  green: { en: "Green", vi: "Xanh lá", ru: "Зелёный", ko: "그린", zh: "绿色" },

  // Flowers
  rose: { en: "Rose", vi: "Hoa hồng", ru: "Роза", ko: "장미", zh: "玫瑰" },
  lily: { en: "Lily", vi: "Hoa ly", ru: "Лилия", ko: "백합", zh: "百合" },
  carnation: {
    en: "Carnation",
    vi: "Cẩm chướng",
    ru: "Гвоздика",
    ko: "카네이션",
    zh: "康乃馨",
  },
  gerbera: {
    en: "Gerbera",
    vi: "Đồng tiền",
    ru: "Гербера",
    ko: "거베라",
    zh: "非洲菊",
  },
  chrysanthemum: {
    en: "Chrysanthemum",
    vi: "Cúc",
    ru: "Хризантема",
    ko: "국화",
    zh: "菊花",
  },
  hydrangea: {
    en: "Hydrangea",
    vi: "Cẩm tú cầu",
    ru: "Гортензия",
    ko: "수국",
    zh: "绣球",
  },
  sunflower: {
    en: "Sunflower",
    vi: "Hướng dương",
    ru: "Подсолнух",
    ko: "해바라기",
    zh: "向日葵",
  },
  orchid: { en: "Orchid", vi: "Lan", ru: "Орхидея", ko: "난초", zh: "兰花" },
  tulip: { en: "Tulip", vi: "Tulip", ru: "Тюльпан", ko: "튤립", zh: "郁金香" },
  "baby-breath": {
    en: "Baby's breath",
    vi: "Baby breath",
    ru: "Гипсофила",
    ko: "안개꽃",
    zh: "满天星",
  },
  eucalyptus: {
    en: "Eucalyptus",
    vi: "Khuynh diệp",
    ru: "Эвкалипт",
    ko: "유칼립투스",
    zh: "尤加利",
  },
  "mixed-flowers": {
    en: "Mixed flowers",
    vi: "Hoa mix",
    ru: "Микс цветов",
    ko: "혼합 꽃",
    zh: "混合花材",
  },

  // Arrangement kinds (if shown as chips)
  bouquet: { en: "Bouquet", vi: "Bó hoa", ru: "Букет", ko: "꽃다발", zh: "花束" },
  "flower-basket": {
    en: "Flower basket",
    vi: "Giỏ hoa",
    ru: "Корзина цветов",
    ko: "꽃바구니",
    zh: "花篮",
  },
  "flower-box": {
    en: "Flower box",
    vi: "Hộp hoa",
    ru: "Коробка с цветами",
    ko: "플라워 박스",
    zh: "花盒",
  },
  vase: {
    en: "Vase arrangement",
    vi: "Bình hoa",
    ru: "Композиция в вазе",
    ko: "화병 어레인지",
    zh: "花瓶插花",
  },

  // Style attributes
  romantic: {
    en: "Romantic",
    vi: "Lãng mạn",
    ru: "Романтичный",
    ko: "로맨틱",
    zh: "浪漫",
  },
  elegant: {
    en: "Elegant",
    vi: "Thanh lịch",
    ru: "Элегантный",
    ko: "우아한",
    zh: "优雅",
  },
  minimalist: {
    en: "Minimalist",
    vi: "Tối giản",
    ru: "Минимализм",
    ko: "미니멀",
    zh: "极简",
  },
  luxury: {
    en: "Luxury",
    vi: "Sang trọng",
    ru: "Люкс",
    ko: "럭셔리",
    zh: "奢华",
  },
  natural: {
    en: "Natural / wildflower",
    vi: "Tự nhiên",
    ru: "Натуральный",
    ko: "내추럴",
    zh: "自然风",
  },
  modern: {
    en: "Modern",
    vi: "Hiện đại",
    ru: "Современный",
    ko: "모던",
    zh: "现代",
  },
  classic: {
    en: "Classic",
    vi: "Cổ điển",
    ru: "Классика",
    ko: "클래식",
    zh: "经典",
  },
};

export function attributeDisplayName(
  attr: { slug: string; nameEn: string; nameVi: string },
  locale: Locale,
): string {
  const mapped = ATTRIBUTE_LOCALE_NAMES[attr.slug];
  if (mapped) return pickLocaleText(mapped, locale);
  return pickLocaleText(
    { en: attr.nameEn, vi: attr.nameVi },
    locale,
  );
}
