import { getProductType } from "@/lib/product-types";
import { sizeLabel, type ProductSizeId } from "@/lib/product-sizes";
import type { Locale } from "@/i18n/config";
import {
  EXTRA_ARRANGEMENTS,
  EXTRA_DETAILS,
  EXTRA_FLOWERS,
  EXTRA_OCCASIONS,
  extraPackaging,
  isExtraMerchantLocale,
} from "./description-locales";

export type MerchantDescriptionLocale = Locale;

export type MerchantDescriptionInput = {
  locale: MerchantDescriptionLocale;
  base: string;
  name: string;
  /** Original catalog text keeps flower detection consistent across languages. */
  sourceText?: string;
  productType?: string | null;
  size?: ProductSizeId;
  flowerSlugs?: string[];
  occasionSlugs?: string[];
  wrapping?: string | null;
  arrangementType?: string | null;
};

const FLOWER_LABELS: Record<string, { vi: string; en: string }> = {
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
  "mixed-flowers": { vi: "hoa mix", en: "mixed flowers" },
};

const OCCASION_LABELS: Record<string, { vi: string; en: string }> = {
  birthday: { vi: "sinh nhật", en: "birthday" },
  romance: { vi: "lãng mạn", en: "romance" },
  anniversary: { vi: "kỷ niệm", en: "anniversary" },
  congratulations: { vi: "chúc mừng", en: "congratulations" },
  condolences: { vi: "chia buồn", en: "condolences" },
  wedding: { vi: "cưới hỏi", en: "wedding" },
  graduation: { vi: "tốt nghiệp", en: "graduation" },
  christmas: { vi: "Giáng sinh", en: "Christmas" },
  everyday: { vi: "hàng ngày", en: "everyday" },
};

const ARRANGEMENT_LABELS: Record<string, { vi: string; en: string }> = {
  bouquet: { vi: "bó hoa", en: "bouquet" },
  "flower-basket": { vi: "giỏ hoa", en: "flower basket" },
  "flower-box": { vi: "hộp hoa", en: "flower box" },
  vase: { vi: "bình hoa", en: "vase arrangement" },
  "stand-tray": { vi: "kệ, lẵng hoa", en: "flower stand" },
  "stand-congrats": { vi: "kệ hoa chúc mừng", en: "congratulatory stand" },
  "stand-funeral": { vi: "kệ hoa viếng", en: "condolence stand" },
  "christmas-tree": { vi: "cây thông trang trí", en: "decorated pine tree" },
};

const NAME_FLOWERS: { slug: string; phrases: string[]; english?: RegExp }[] = [
  { slug: "rose", phrases: ["hoa hồng"], english: /\broses?\b/i },
  { slug: "lily", phrases: ["hoa ly"], english: /\blil(?:y|ies)\b/i },
  { slug: "carnation", phrases: ["cẩm chướng"], english: /\bcarnations?\b/i },
  { slug: "gerbera", phrases: ["đồng tiền"], english: /\bgerberas?\b/i },
  { slug: "chrysanthemum", phrases: ["hoa cúc"], english: /\bchrysanthemums?\b/i },
  { slug: "hydrangea", phrases: ["cẩm tú cầu", "tú cầu"], english: /\bhydrangeas?\b/i },
  { slug: "sunflower", phrases: ["hướng dương"], english: /\bsunflowers?\b/i },
  { slug: "orchid", phrases: ["hoa lan"], english: /\borchids?\b/i },
  { slug: "tulip", phrases: ["tulip"], english: /\btulips?\b/i },
  { slug: "baby-breath", phrases: ["baby breath"], english: /\bbaby'?s breath\b/i },
  { slug: "eucalyptus", phrases: ["khuynh diệp"], english: /\beucalyptus\b/i },
];

const PACKAGING_HINT =
  /paper|wrap|ribbon|mesh|box|basket|vase|kraft|bow|greenery|giấy|gói|nơ|ruy|hộp|giỏ|bình/i;

function unique(values: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

function flowerLabel(slug: string, locale: MerchantDescriptionLocale) {
  if (isExtraMerchantLocale(locale)) return EXTRA_FLOWERS[slug]?.[locale] || "";
  return FLOWER_LABELS[slug]?.[locale] || "";
}

export function flowersFromText(text: string) {
  const haystack = text.toLowerCase();
  return NAME_FLOWERS.filter(
    (item) =>
      item.phrases.some((phrase) => haystack.includes(phrase)) ||
      Boolean(item.english?.test(text)),
  ).map((item) => item.slug);
}

function packagingContents(
  wrapping: string,
  locale: MerchantDescriptionLocale,
) {
  const text = wrapping.replace(/\s+/g, " ").trim().replace(/\.$/, "");
  if (!text || !PACKAGING_HINT.test(text)) return "";
  if (locale === "en") return text;
  if (/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(text)) {
    return text;
  }
  return vietnamesePackaging(text);
}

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
    const color =
      colorNear(text, "paper") ||
      colorNear(text, "wrapping") ||
      colorNear(text, "wrap");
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

export function merchantProductType(
  productType: string,
  locale: MerchantDescriptionLocale,
): string {
  const typeMeta = getProductType(productType);
  if (isExtraMerchantLocale(locale)) {
    const label = EXTRA_ARRANGEMENTS[typeMeta.slug]?.[locale];
    if (label) return label.charAt(0).toUpperCase() + label.slice(1);
  }
  return locale === "vi" ? typeMeta.nameVi : typeMeta.nameEn;
}

export function buildMerchantDescription(input: MerchantDescriptionInput) {
  const locale = input.locale;
  const extra = isExtraMerchantLocale(locale) ? locale : null;
  const typeLabel = merchantProductType(input.productType || "bouquet", locale);
  const flowerSlugs = unique([
    ...(input.flowerSlugs || []),
    ...flowersFromText(`${input.name} ${input.base} ${input.sourceText || ""}`),
  ]);
  const flowers = flowerSlugs
    .map((slug) => flowerLabel(slug, locale))
    .filter(Boolean);
  const occasions = unique(input.occasionSlugs || [])
    .map(
      (slug) =>
        (extra
          ? EXTRA_OCCASIONS[slug]?.[extra]
          : OCCASION_LABELS[slug]?.[locale as "vi" | "en"]) || "",
    )
    .filter(Boolean);
  const arrangementKey =
    input.productType && input.productType !== "bouquet"
      ? input.arrangementType === "flower-box" || input.arrangementType === "vase"
        ? input.arrangementType
        : input.productType
      : input.arrangementType || "bouquet";
  const arrangement =
    (extra
      ? EXTRA_ARRANGEMENTS[arrangementKey]?.[extra]
      : ARRANGEMENT_LABELS[arrangementKey]?.[locale as "vi" | "en"]) || typeLabel;
  const packaging = extra
    ? extraPackaging(input.wrapping || "", extra)
    : packagingContents(input.wrapping || "", locale as "vi" | "en");
  const contents: string[] = [arrangement];
  if (flowers.length) contents.push(flowers.join(locale === "zh" ? "、" : ", "));
  if (
    /sen đá/i.test(`${input.name} ${input.base}`) ||
    (extra && /succulent|sen đá/i.test(input.sourceText || ""))
  ) {
    contents.push(
      extra
        ? EXTRA_DETAILS[extra].succulent
        : locale === "vi"
          ? "sen đá"
          : "succulent",
    );
  }
  if (input.productType === "christmas-tree") {
    contents.push(
      extra
        ? EXTRA_DETAILS[extra].tree
        : locale === "vi"
        ? "thông thật trang trí tay"
        : "hand-decorated real pine",
    );
  }
  if (packaging) contents.push(packaging);

  const details = extra
    ? (() => {
        const d = EXTRA_DETAILS[extra];
        const zh = extra === "zh";
        const list = zh ? "、" : ", ";
        const field = (label: string, value: string) =>
          zh ? `${label}：${value}。` : `${label}: ${value}.`;
        return [
          field(d.type, typeLabel),
          flowers.length ? field(d.flowers, flowers.join(list)) : "",
          field(d.contents, contents.join(zh ? "；" : "; ")),
          occasions.length ? field(d.occasion, occasions.join(list)) : "",
          input.size ? field(d.size, sizeLabel(input.size, extra)) : "",
        ];
      })()
    : locale === "vi"
      ? [
          `Loại: ${typeLabel}.`,
          flowers.length ? `Loài hoa: ${flowers.join(", ")}.` : "",
          `Nội dung: ${contents.join("; ")}.`,
          occasions.length ? `Dịp đặc biệt: ${occasions.join(", ")}.` : "",
          input.size ? `Kích thước: ${sizeLabel(input.size, "vi")}.` : "",
        ]
      : [
          `Type: ${typeLabel}.`,
          flowers.length ? `Flowers: ${flowers.join(", ")}.` : "",
          `Contents: ${contents.join("; ")}.`,
          occasions.length ? `Occasion: ${occasions.join(", ")}.` : "",
          input.size ? `Size: ${sizeLabel(input.size, "en")}.` : "",
        ];

  let base = input.base.replace(/\s+/g, " ").trim();
  if (extra && base && !/[.!?。！？…]$/.test(base)) {
    base += extra === "zh" ? "。" : ".";
  }
  return [base, ...details.filter(Boolean)]
    .filter(Boolean)
    .join(extra === "zh" ? "" : " ");
}
