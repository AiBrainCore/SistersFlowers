import { getProductType } from "@/lib/product-types";
import { sizeLabel, type ProductSizeId } from "@/lib/product-sizes";
import type { Locale } from "@/i18n/config";
import {
  EXTRA_ARRANGEMENTS,
  EXTRA_FLOWERS,
  EXTRA_OCCASIONS,
  extraPackaging,
  isExtraMerchantLocale,
} from "./description-locales";
import type { ProductFacts } from "./product-facts";

export type MerchantDescriptionLocale = Locale;

const FLOWER_LABELS: Record<string, Record<"vi" | "en", string>> = {
  rose: { vi: "hoa hồng", en: "roses" },
  lily: { vi: "hoa ly", en: "lilies" },
  carnation: { vi: "cẩm chướng", en: "carnations" },
  gerbera: { vi: "đồng tiền", en: "gerberas" },
  chrysanthemum: { vi: "cúc", en: "chrysanthemums" },
  hydrangea: { vi: "cẩm tú cầu", en: "hydrangeas" },
  sunflower: { vi: "hướng dương", en: "sunflowers" },
  orchid: { vi: "lan", en: "orchids" },
  tulip: { vi: "tulip", en: "tulips" },
  "baby-breath": { vi: "baby breath", en: "baby's breath" },
  eucalyptus: { vi: "khuynh diệp", en: "eucalyptus" },
  anthurium: { vi: "hồng môn", en: "anthuriums" },
  "mixed-flowers": { vi: "hoa mix", en: "mixed flowers" },
};

const OCCASION_LABELS: Record<string, Record<"vi" | "en", string>> = {
  birthday: { vi: "sinh nhật", en: "a birthday" },
  romance: { vi: "dịp lãng mạn", en: "a romantic occasion" },
  anniversary: { vi: "kỷ niệm", en: "an anniversary" },
  congratulations: { vi: "chúc mừng", en: "congratulations" },
  condolences: { vi: "chia buồn", en: "condolences" },
  wedding: { vi: "cưới hỏi", en: "a wedding" },
  graduation: { vi: "tốt nghiệp", en: "graduation" },
  christmas: { vi: "Giáng sinh", en: "Christmas" },
  everyday: { vi: "quà hàng ngày", en: "an everyday gift" },
};

const ARRANGEMENT_LABELS: Record<string, Record<"vi" | "en", string>> = {
  bouquet: { vi: "bó hoa", en: "bouquet" },
  "flower-basket": { vi: "giỏ hoa", en: "flower basket" },
  "flower-box": { vi: "hộp hoa", en: "flower box" },
  vase: { vi: "bình hoa", en: "vase arrangement" },
  "stand-tray": { vi: "kệ hoa", en: "flower stand" },
  "stand-congrats": { vi: "kệ hoa chúc mừng", en: "congratulatory stand" },
  "stand-funeral": { vi: "kệ hoa viếng", en: "condolence stand" },
  "christmas-tree": { vi: "cây thông trang trí", en: "decorated pine tree" },
};

const RU_FLOWER_GENITIVE: Record<string, string> = {
  rose: "роз",
  lily: "лилий",
  carnation: "гвоздик",
  gerbera: "гербер",
  chrysanthemum: "хризантем",
  hydrangea: "гортензий",
  sunflower: "подсолнухов",
  orchid: "орхидей",
  tulip: "тюльпанов",
  "baby-breath": "гипсофилы",
  eucalyptus: "эвкалипта",
  anthurium: "антуриумов",
  "mixed-flowers": "смешанных цветов",
};

const COLOR_WORDS: Record<string, Record<Locale, string>> = {
  pink: { vi: "hồng", en: "pink", ru: "розовый", ko: "분홍색", zh: "粉色" },
  red: { vi: "đỏ", en: "red", ru: "красный", ko: "빨간색", zh: "红色" },
  white: { vi: "trắng", en: "white", ru: "белый", ko: "흰색", zh: "白色" },
  yellow: { vi: "vàng", en: "yellow", ru: "жёлтый", ko: "노란색", zh: "黄色" },
  orange: { vi: "cam", en: "orange", ru: "оранжевый", ko: "주황색", zh: "橙色" },
  purple: { vi: "tím", en: "purple", ru: "фиолетовый", ko: "보라색", zh: "紫色" },
  blue: { vi: "xanh dương", en: "blue", ru: "синий", ko: "파란색", zh: "蓝色" },
  pastel: { vi: "pastel", en: "pastel", ru: "пастельный", ko: "파스텔", zh: "柔和色" },
  cream: { vi: "kem", en: "cream", ru: "кремовый", ko: "크림색", zh: "奶油色" },
  green: { vi: "xanh lá", en: "green", ru: "зелёный", ko: "초록색", zh: "绿色" },
};

const PACKAGING_HINT =
  /paper|wrap|ribbon|mesh|box|basket|vase|kraft|bow|greenery|giấy|gói|nơ|ruy|hộp|giỏ|bình/i;

const PACKAGING_COLORS: Record<string, string> = {
  black: "đen",
  white: "trắng",
  pink: "hồng",
  blue: "xanh",
  red: "đỏ",
  green: "xanh lá",
  cream: "kem",
  kraft: "kraft",
};

function flowerLabel(slug: string, locale: Locale) {
  if (isExtraMerchantLocale(locale)) return EXTRA_FLOWERS[slug]?.[locale] || "";
  return FLOWER_LABELS[slug]?.[locale] || "";
}

function occasionLabel(slug: string, locale: Locale) {
  if (isExtraMerchantLocale(locale)) return EXTRA_OCCASIONS[slug]?.[locale] || "";
  return OCCASION_LABELS[slug]?.[locale] || "";
}

function arrangementLabel(facts: ProductFacts, locale: Locale) {
  const key =
    facts.productType !== "bouquet"
      ? facts.arrangementType === "flower-box" || facts.arrangementType === "vase"
        ? facts.arrangementType
        : facts.productType
      : facts.arrangementType || "bouquet";
  if (isExtraMerchantLocale(locale)) {
    return EXTRA_ARRANGEMENTS[key]?.[locale] || getProductType(facts.productType).nameEn;
  }
  return ARRANGEMENT_LABELS[key]?.[locale] || getProductType(facts.productType)[locale === "vi" ? "nameVi" : "nameEn"];
}

function joinList(values: string[], locale: Locale) {
  if (locale === "zh") return values.join("、");
  if (values.length <= 1) return values[0] || "";
  const and = locale === "vi" ? " và " : locale === "ru" ? " и " : locale === "ko" ? ", " : " and ";
  if (locale === "ko") return values.join(", ");
  return `${values.slice(0, -1).join(", ")}${and}${values[values.length - 1]}`;
}

function colorNear(text: string, noun: string) {
  const before = text.match(
    new RegExp(`\\b(black|white|pink|blue|red|green|cream|kraft)\\s+(?:\\w+\\s+){0,2}${noun}`),
  );
  if (before) return PACKAGING_COLORS[before[1]] || "";
  const after = text.match(
    new RegExp(`${noun}\\s+(?:\\w+\\s+){0,2}(black|white|pink|blue|red|green|cream|kraft)`),
  );
  return after ? PACKAGING_COLORS[after[1]] || "" : "";
}

function vietnamesePackaging(raw: string) {
  const text = raw.toLowerCase();
  const parts: string[] = [];
  if (/\bmesh\b/.test(text)) {
    const color = colorNear(text, "mesh");
    parts.push(color ? `lưới ${color}` : "lưới");
  } else if (/\b(paper|wrap|wrapping)\b/.test(text)) {
    const color = colorNear(text, "paper") || colorNear(text, "wrapping") || colorNear(text, "wrap");
    parts.push(color ? `giấy ${color}` : "giấy gói");
  }
  if (/\b(ribbon|ribbons|bow)\b/.test(text)) {
    const color = colorNear(text, "ribbon") || colorNear(text, "bow");
    parts.push(color ? `ruy băng ${color}` : "ruy băng");
  }
  if (/\bbox\b/.test(text)) parts.push("hộp");
  if (/\bbasket\b/.test(text)) parts.push("giỏ");
  if (/\bvase\b/.test(text)) parts.push("bình");
  if (/\bgreenery\b/.test(text)) parts.push("lá xanh");
  return parts.join(", ");
}

function packagingText(wrapping: string, locale: Locale) {
  const text = wrapping.replace(/\s+/g, " ").trim().replace(/\.$/, "");
  if (!text || !PACKAGING_HINT.test(text)) return "";
  const localized = {
    vi: /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(text)
      ? text
      : vietnamesePackaging(text),
    en: text,
    ru: extraPackaging(text, "ru"),
    ko: extraPackaging(text, "ko"),
    zh: extraPackaging(text, "zh"),
  };
  if (!localized.vi || !localized.ru || !localized.ko || !localized.zh) return "";
  return localized[locale];
}

export function merchantProductType(productType: string, locale: Locale): string {
  const typeMeta = getProductType(productType);
  if (isExtraMerchantLocale(locale)) {
    const label = EXTRA_ARRANGEMENTS[typeMeta.slug]?.[locale];
    if (label) return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return locale === "vi" ? typeMeta.nameVi : typeMeta.nameEn;
}

export type MerchantProductDetail = {
  section: string;
  name: string;
  value: string;
};

const DETAIL_SECTION: Record<Locale, string> = {
  vi: "Sản phẩm",
  en: "Product",
  ru: "Товар",
  ko: "상품",
  zh: "商品",
};

export function merchantProductDetails(
  facts: ProductFacts,
  locale: Locale,
): MerchantProductDetail[] {
  const details: MerchantProductDetail[] = [];
  const flowers = facts.flowers.map((slug) => flowerLabel(slug, locale)).filter(Boolean);
  const occasions = facts.occasions.map((slug) => occasionLabel(slug, locale)).filter(Boolean);
  const packaging = packagingText(facts.packaging, locale);
  const names = {
    vi: { flowers: "Loài hoa", occasion: "Dịp", packaging: "Gói" },
    en: { flowers: "Flowers", occasion: "Occasion", packaging: "Packaging" },
    ru: { flowers: "Цветы", occasion: "Повод", packaging: "Упаковка" },
    ko: { flowers: "꽃", occasion: "용도", packaging: "포장" },
    zh: { flowers: "花材", occasion: "场合", packaging: "包装" },
  }[locale];
  const section = DETAIL_SECTION[locale];
  if (flowers.length) {
    details.push({
      section,
      name: names.flowers,
      value: flowers.join(locale === "zh" ? "、" : ", ").slice(0, 150),
    });
  }
  if (occasions.length) {
    details.push({
      section,
      name: names.occasion,
      value: occasions.join(locale === "zh" ? "、" : ", ").slice(0, 150),
    });
  }
  if (packaging) details.push({ section, name: names.packaging, value: packaging.slice(0, 150) });
  return details.filter((row) => row.value && row.name.length <= 140);
}

/** Channel description from resolved facts. Does not read SEO text or localized product copy. */
export function buildMerchantDescription(input: {
  locale: Locale;
  facts: ProductFacts;
  size?: ProductSizeId;
}) {
  const { locale, facts } = input;
  const arrangement = arrangementLabel(facts, locale);
  const flowers = facts.flowers
    .map((slug) =>
      locale === "ru" ? RU_FLOWER_GENITIVE[slug] || flowerLabel(slug, locale) : flowerLabel(slug, locale),
    )
    .filter(Boolean);
  const colors = facts.colors.map((slug) => COLOR_WORDS[slug]?.[locale] || "").filter(Boolean);
  const occasions = facts.occasions.map((slug) => occasionLabel(slug, locale)).filter(Boolean);
  const packaging = packagingText(facts.packaging, locale);
  const size = input.size ? sizeLabel(input.size, locale) : "";
  const flowerText = joinList(flowers, locale);
  const colorText = joinList(colors, locale);
  const occasionText = joinList(occasions, locale);

  if (facts.productType === "christmas-tree") {
    const tree = {
      vi: `Cây thông Noel thật, được trang trí tay${size ? `, kích thước ${size}` : ""}.`,
      en: `A real Christmas pine tree, decorated by hand${size ? `, size ${size}` : ""}.`,
      ru: `Настоящая новогодняя сосна, украшенная вручную${size ? `, размер ${size}` : ""}.`,
      ko: `손으로 장식한 진짜 크리스마스 소나무${size ? `, 크기 ${size}` : ""}.`,
      zh: `手工装饰的真松树圣诞树${size ? `，尺寸${size}` : ""}。`,
    }[locale];
    return tree;
  }

  if (facts.succulent) {
    const plant = {
      vi: `Chậu sen đá${colorText ? ` màu ${colorText}` : ""}${packaging ? `. Cách gói: ${packaging}` : ""}.`,
      en: `A potted succulent${colorText ? ` in ${colorText}` : ""}${packaging ? `. Packaging: ${packaging}` : ""}.`,
      ru: `Суккулент в горшке${colorText ? `, цвет ${colorText}` : ""}${packaging ? `, ${packaging}` : ""}.`,
      ko: `화분에 심은 다육식물${colorText ? `, 색상 ${colorText}` : ""}${packaging ? `, ${packaging}` : ""}.`,
      zh: `盆栽多肉植物${colorText ? `，颜色${colorText}` : ""}${packaging ? `，${packaging}` : ""}。`,
    }[locale];
    return plant;
  }

  const sentences: string[] = [];
  if (locale === "vi") {
    sentences.push(
      `${arrangement.charAt(0).toUpperCase()}${arrangement.slice(1)}${flowerText ? ` gồm ${flowerText}` : ""}${colorText ? `, tông ${colorText}` : ""}${size ? `, kích thước ${size}` : ""}.`,
    );
    if (packaging) sentences.push(`Cách gói: ${packaging}.`);
    if (occasionText) sentences.push(`Phù hợp cho ${occasionText}.`);
  } else if (locale === "en") {
    sentences.push(
      `A ${size ? `${size.toLowerCase()} ` : ""}${arrangement}${flowerText ? ` of ${flowerText}` : ""}${colorText ? ` in ${colorText}` : ""}.`,
    );
    if (packaging) sentences.push(`Packaging: ${packaging}.`);
    if (occasionText) sentences.push(`Suitable for ${occasionText}.`);
  } else if (locale === "ru") {
    sentences.push(
      `${arrangement.charAt(0).toUpperCase()}${arrangement.slice(1)}${flowerText ? ` из ${flowerText}` : ""}${colorText ? `, цвет ${colorText}` : ""}${size ? `, размер ${size}` : ""}.`,
    );
    if (packaging) sentences.push(`Упаковка: ${packaging}.`);
    if (occasionText) sentences.push(`Подходит для: ${occasionText}.`);
  } else if (locale === "ko") {
    sentences.push(
      `${flowerText ? `${flowerText} ` : ""}${arrangement}${colorText ? `, 색상 ${colorText}` : ""}${size ? `, 크기 ${size}` : ""}.`,
    );
    if (packaging) sentences.push(`포장: ${packaging}.`);
    if (occasionText) sentences.push(`${occasionText}에 어울립니다.`);
  } else {
    sentences.push(
      `${flowerText || arrangement}${colorText ? `，颜色${colorText}` : ""}${size ? `，尺寸${size}` : ""}。`,
    );
    if (packaging) sentences.push(`包装：${packaging}。`);
    if (occasionText) sentences.push(`适合${occasionText}。`);
  }
  return sentences.join(locale === "zh" ? "" : " ");
}
