import type { Locale } from "@/i18n/config";
import type { Product } from "@/data/products";
import { foldIvoryText, parseIvoryBudgetRequest, type IvoryBudgetMode } from "./intent";
import {
  defaultNetworkSize,
  getNetworkSellPrice,
  offeredNetworkSizes,
} from "@/lib/network-pricing";
import { productUsesSizeLadder, type ProductSizeId } from "@/lib/product-sizes";
import type { IvoryCity } from "./types";

export type IvorySearchRequest = {
  sku?: string;
  budgetMaxVnd?: number;
  budgetMode?: IvoryBudgetMode;
  city?: IvoryCity;
  flower?: string;
  color?: string;
  occasion?: string;
  style?: string;
  productType?: string;
  size?: ProductSizeId;
  excludeSlugs?: string[];
  deliveryTimingRequested?: boolean;
  text: string;
};

const FLOWER_SYNONYMS: Record<string, string[]> = {
  rose: ["rose", "roses", "hong", "hoa hong", "роза", "розы", "роз", "장미", "玫瑰"],
  lily: ["lily", "lilies", "hoa ly", "hoa li", "ly", "loa ken", "лилия", "лилии", "백합", "百合"],
  tulip: ["tulip", "tulips", "hoa tulip", "hoa uat kim huong", "тюльпан", "튤립", "郁金香"],
  sunflower: ["sunflower", "huong duong", "подсолнух", "해바라기", "向日葵"],
  orchid: ["orchid", "lan", "hoa lan", "орхидея", "난초", "兰花"],
  carnation: ["carnation", "cam chuong", "гвоздика", "카네이션", "康乃馨"],
  hydrangea: ["hydrangea", "cam tu cau", "гортензия", "수국", "绣球"],
  gerbera: ["gerbera", "dong tien", "гербера", "거베라", "非洲菊"],
  chrysanthemum: ["chrysanthemum", "hoa cuc", "хризантема", "국화", "菊花"],
  "baby-breath": ["baby's breath", "baby breath", "hoa baby", "гипсофила", "안개꽃", "满天星"],
  eucalyptus: ["eucalyptus", "bach dan", "khuynh diep", "эвкалипт", "유칼립투스", "尤加利"],
};

const COLOR_SYNONYMS: Record<string, string[]> = {
  red: ["red", "do", "đỏ", "красн", "빨간", "红"],
  pink: ["pink", "mau hong", "màu hồng", "розов", "분홍", "粉色"],
  white: ["white", "trang", "trắng", "бел", "흰", "白"],
  yellow: ["yellow", "vang", "vàng", "желт", "노란", "黄"],
  blue: ["blue", "xanh duong", "син", "파란", "蓝"],
  purple: ["purple", "tim", "фиолет", "보라", "紫"],
  orange: ["orange", "mau cam", "оранжев", "주황", "橙色"],
  green: ["green", "xanh la", "зелен", "초록", "绿色"],
  cream: ["cream", "mau kem", "кремов", "크림색", "奶油色"],
  pastel: ["pastel", "mau pastel", "пастель", "파스텔", "粉彩"],
};

const OCCASION_SYNONYMS: Record<string, string[]> = {
  birthday: ["birthday", "sinh nhat", "sinh nhật", "день рождения", "дня рождения", "생일", "生日"],
  anniversary: ["anniversary", "ky niem", "kỷ niệm", "годовщина", "기념일", "周年"],
  romance: ["romance", "love", "lang man", "lãng mạn", "любов", "사랑", "爱情"],
  congratulations: ["congratulations", "chuc mung", "chúc mừng", "поздрав", "축하", "祝贺"],
  graduation: ["graduation", "tot nghiep", "tốt nghiệp", "выпуск", "졸업", "毕业"],
  wedding: ["wedding", "cuoi", "cưới", "свадьб", "결혼", "婚礼"],
  condolences: ["condolence", "funeral", "chia buon", "chia buồn", "соболезн", "조의", "慰问"],
  christmas: ["christmas", "giang sinh", "giáng sinh", "рождеств", "크리스마스", "圣诞"],
};

const STYLE_SYNONYMS: Record<string, string[]> = {
  wrapped: ["wrapped", "wrap", "goi", "gói"],
  ribbon: ["ribbon", "no", "nơ"],
  garden: ["garden", "vuon", "vườn"],
};

const TYPE_SYNONYMS: Record<string, string[]> = {
  bouquet: ["bouquet", "bo hoa", "bó hoa", "букет", "꽃다발", "花束"],
  "flower-basket": ["basket", "gio hoa", "giỏ hoa", "корзин", "바구니", "花篮"],
  "christmas-tree": ["christmas tree", "cay thong", "cây thông", "ёлка", "트리", "圣诞树"],
  "stand-congrats": ["congratulatory stand", "ke hoa chuc mung", "ke hoa khai truong", "цветочная стойка", "축하 화환", "庆典花架"],
  "stand-funeral": ["condolence stand", "funeral stand", "ke hoa chia buon", "ke hoa vieng", "траурный венок", "근조 화환", "悼念花圈"],
};

const CITY_SYNONYMS: Record<IvoryCity, string[]> = {
  danang: ["da nang", "danang", "đà nẵng", "дананг", "다낭", "岘港"],
  dalat: ["da lat", "dalat", "đà lạt", "далат", "달랏", "大叻"],
};

/** City named in a short reply. Null when both or neither city is named. */
export function detectIvoryCityMention(text: string): IvoryCity | null {
  const folded = foldIvoryText(text);
  const hits = (Object.keys(CITY_SYNONYMS) as IvoryCity[]).filter((city) =>
    CITY_SYNONYMS[city].some((phrase) => includesPhrase(folded, phrase)),
  );
  return hits.length === 1 ? hits[0]! : null;
}

function includesPhrase(text: string, phrase: string) {
  const foldedPhrase = foldIvoryText(phrase);
  if (!foldedPhrase) return false;
  // Chinese and Korean commonly attach words without spaces or with particles.
  // Cyrillic matching allows inflected endings while still requiring a word start.
  const foldedNfc = foldedPhrase.normalize("NFC");
  if (/[\p{Script=Han}\p{Script=Hangul}]/u.test(foldedNfc)) return foldIvoryText(text).normalize("NFC").includes(foldedNfc);
  const escaped = foldedPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const suffix = /\p{Script=Cyrillic}/u.test(foldedPhrase) ? "\\p{Script=Cyrillic}*" : "";
  const bounded = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}${suffix}(?:$|[^\\p{L}\\p{N}])`, "u");
  return bounded.test(text) || bounded.test(foldIvoryText(text));
}

function findSynonym(text: string, table: Record<string, string[]>) {
  const folded = foldIvoryText(text);
  const plain = text.toLowerCase();
  for (const [slug, phrases] of Object.entries(table)) {
    if (phrases.some((phrase) => includesPhrase(folded, phrase) || includesPhrase(plain, phrase))) {
      return slug;
    }
  }
  return undefined;
}

export function parseIvorySku(text: string) {
  const match = text.toUpperCase().match(/\bSF-[A-Z0-9-]{2,40}\b/);
  return match?.[0];
}

export function parseIvorySearch(text: string): IvorySearchRequest {
  const folded = foldIvoryText(text);
  const city = (Object.keys(CITY_SYNONYMS) as IvoryCity[]).find((slug) =>
    CITY_SYNONYMS[slug].some((phrase) => includesPhrase(folded, phrase) || includesPhrase(text.toLowerCase(), phrase)),
  );
  const flower = findSynonym(text, FLOWER_SYNONYMS);
  const color = findSynonym(text, COLOR_SYNONYMS);
  const budget = parseIvoryBudgetRequest(text);
  return {
    sku: parseIvorySku(text),
    budgetMaxVnd: budget?.amount,
    budgetMode: budget?.mode,
    city,
    flower,
    color,
    occasion: findSynonym(text, OCCASION_SYNONYMS),
    style: findSynonym(text, STYLE_SYNONYMS),
    productType: findSynonym(text, TYPE_SYNONYMS),
    text,
  };
}

/** A budget-only follow-up refines the most recent catalogue request, without carrying stale fields into new queries. */
export function refineIvorySearch(current: IvorySearchRequest, previous: IvorySearchRequest | undefined, city: IvoryCity): IvorySearchRequest {
  if (!previous || previous.city !== city || current.budgetMaxVnd == null ||
      current.sku || current.flower || current.color || current.occasion || current.style || current.productType || current.city) return current;
  // Avoid treating an address, date, order number, or other text as a budget refinement.
  const folded = foldIvoryText(current.text);
  if (!/^(?:(?:under|below|around|about|budget|duoi|khoang|tam|toi da|до|около|예산|以下|预算)\s*)?[\d.,\s]+(?:k|vnd|d|₫|trieu|nghin|ngan)?[\s!?.]*$/iu.test(folded)) return current;
  return { ...previous, budgetMaxVnd: current.budgetMaxVnd, budgetMode: current.budgetMode, text: current.text };
}

function productHaystack(product: Product) {
  const attributeText = (product.attributes || [])
    .map((attribute) => `${attribute.slug} ${attribute.nameEn} ${attribute.nameVi} ${attribute.kind}`)
    .join(" ");
  const categoryText = (product.categories || [])
    .map((category) => `${category.slug} ${category.nameEn} ${category.nameVi}`)
    .join(" ");
  return foldIvoryText(
    [
      product.sku || "",
      product.slug,
      product.productType || "",
      product.accent || "",
      product.names.en,
      product.names.vi,
      product.names.ru || "",
      product.names.ko || "",
      product.names.zh || "",
      product.blurb.en,
      product.blurb.vi,
      product.blurb.ru || "",
      product.blurb.ko || "",
      product.blurb.zh || "",
      product.story.en,
      product.story.vi,
      product.tags.en,
      product.tags.vi,
      attributeText,
      categoryText,
    ].join(" "),
  );
}

function hasAttribute(product: Product, kind: string, slug: string) {
  return (product.attributes || []).some(
    (attribute) => attribute.kind === kind && attribute.slug === slug,
  );
}

function flowerNameHit(product: Product, flower: string) {
  if (hasAttribute(product, "flower", flower)) return true;
  const name = foldIvoryText(
    `${product.names.en} ${product.names.vi} ${product.names.ru || ""} ${product.names.ko || ""} ${product.names.zh || ""} ${product.tags.en} ${product.tags.vi}`,
  );
  return (FLOWER_SYNONYMS[flower] || [flower]).some((phrase) => includesPhrase(name, phrase));
}

function matchesFlower(product: Product, flower: string) {
  if (flowerNameHit(product, flower)) return true;
  const hay = productHaystack(product);
  return (FLOWER_SYNONYMS[flower] || [flower]).some((phrase) => includesPhrase(hay, phrase));
}

const COLOR_SLUGS = Object.keys(COLOR_SYNONYMS);

function colorMentioned(text: string, color: string) {
  return (COLOR_SYNONYMS[color] || [color]).some((phrase) => includesPhrase(text, phrase));
}

function productNameText(product: Product) {
  return [
    product.names.en,
    product.names.vi,
    product.names.ru || "",
    product.names.ko || "",
    product.names.zh || "",
  ].join(" ");
}

function colorsInText(text: string) {
  return COLOR_SLUGS.filter((color) => colorMentioned(text, color));
}

function attributeColors(product: Product) {
  const found = new Set<string>();
  for (const attribute of product.attributes || []) {
    if (attribute.kind !== "color") continue;
    const slug = foldIvoryText(attribute.slug);
    if (COLOR_SYNONYMS[slug]) found.add(slug);
    const label = `${attribute.slug} ${attribute.nameEn} ${attribute.nameVi}`;
    for (const color of colorsInText(label)) found.add(color);
  }
  return found;
}

function accentColor(product: Product) {
  const accent = foldIvoryText(product.accent || "");
  return COLOR_SYNONYMS[accent] ? accent : undefined;
}

/**
 * Color comes from catalog color attributes, a color accent, and the product name.
 * Blurb and story are ignored, so a description word cannot override the name.
 */
function matchesColor(product: Product, color: string) {
  const nameColors = colorsInText(productNameText(product));
  if (nameColors.length > 0 && !nameColors.includes(color)) return false;
  if (nameColors.includes(color)) return true;
  if (attributeColors(product).has(color)) return true;
  if (accentColor(product) === color) return true;
  return false;
}

export type IvoryOffer = {
  size?: ProductSizeId;
  priceVnd: number;
};

export function offeredPrices(product: Product): IvoryOffer[] {
  if (!productUsesSizeLadder(product.productType)) {
    return product.price > 0 ? [{ priceVnd: product.price }] : [];
  }
  const sizes = offeredNetworkSizes(product);
  if (!sizes.length) {
    return product.price > 0 ? [{ priceVnd: product.price }] : [];
  }
  const offers: IvoryOffer[] = [];
  for (const size of sizes) {
    const price = getNetworkSellPrice(product, size);
    if (price) offers.push({ size, priceVnd: price });
  }
  return offers;
}

/** Size and price that satisfy the budget. About picks the closest price at or under the amount. */
export function chooseIvoryOffer(
  product: Product,
  request: Pick<IvorySearchRequest, "budgetMaxVnd" | "budgetMode" | "size">,
): IvoryOffer | null {
  const offers = offeredPrices(product).filter(offer => !request.size || offer.size===request.size);
  if (!offers.length) return null;
  const budget = request.budgetMaxVnd;
  if (budget == null) {
    const fallback = defaultNetworkSize(product);
    const preferred =
      (fallback && offers.find((offer) => offer.size === fallback)) ||
      offers.reduce((best, offer) => (offer.priceVnd < best.priceVnd ? offer : best));
    return preferred;
  }
  const fitting = offers.filter((offer) => offer.priceVnd <= budget);
  if (!fitting.length) return null;
  if (request.budgetMode === "about") {
    return fitting.reduce((best, offer) => {
      const bestGap = Math.abs(best.priceVnd - budget);
      const gap = Math.abs(offer.priceVnd - budget);
      if (gap !== bestGap) return gap < bestGap ? offer : best;
      return offer.priceVnd > best.priceVnd ? offer : best;
    });
  }
  const listed = offers.reduce((best, offer) =>
    offer.priceVnd < best.priceVnd ? offer : best,
  );
  if (listed.priceVnd <= budget) return listed;
  return fitting.reduce((best, offer) =>
    offer.priceVnd > best.priceVnd ? offer : best,
  );
}

function matchesOccasion(product: Product, occasion: string) {
  if ((product.categories || []).some((category) => category.slug === occasion)) return true;
  const hay = productHaystack(product);
  return (OCCASION_SYNONYMS[occasion] || [occasion]).some((phrase) => includesPhrase(hay, phrase));
}

function matchesStyle(product: Product, style: string) {
  if (hasAttribute(product, "style", style)) return true;
  const hay = productHaystack(product);
  return (STYLE_SYNONYMS[style] || [style]).some((phrase) => includesPhrase(hay, phrase));
}

function withinBudget(product: Product, request: IvorySearchRequest) {
  if (request.budgetMaxVnd == null && !request.size) return true;
  return chooseIvoryOffer(product, request) != null;
}

export function productMatchesSearch(
  product: Product,
  request: IvorySearchRequest,
  options?: { ignoreBudget?: boolean },
) {
  if (product.published === false || product.price <= 0 || request.excludeSlugs?.includes(product.slug)) return false;
  if (request.sku && (product.sku || "").toUpperCase() !== request.sku) return false;
  if (request.flower && !matchesFlower(product, request.flower)) return false;
  if (request.color && !matchesColor(product, request.color)) return false;
  if (request.occasion && !matchesOccasion(product, request.occasion)) return false;
  if (request.style && !matchesStyle(product, request.style)) return false;
  if (request.productType && product.productType !== request.productType) return false;
  if (!withinBudget(product, options?.ignoreBudget ? {...request,budgetMaxVnd:undefined} : request)) return false;
  return true;
}

export function productMatchesExactSearch(product: Product, request: IvorySearchRequest) {
  if (!productMatchesSearch(product, request)) return false;
  if (request.flower && !flowerNameHit(product, request.flower)) return false;
  return true;
}

export function rankIvoryProducts(products: Product[], request: IvorySearchRequest) {
  return products
    .filter((product) => productMatchesExactSearch(product, request))
    .sort((a, b) => {
      const nameHit = (product: Product) => {
        if (!request.flower) return 0;
        const name = foldIvoryText(`${product.names.en} ${product.names.vi} ${product.names.ru || ""} ${product.names.ko || ""} ${product.names.zh || ""}`);
        return (FLOWER_SYNONYMS[request.flower] || []).some((phrase) => includesPhrase(name, phrase)) ? 1 : 0;
      };
      if (nameHit(b) !== nameHit(a)) return nameHit(b) - nameHit(a);
      const ratingA = a.ratingCount ? (a.ratingSum || 0) / a.ratingCount : 0;
      const ratingB = b.ratingCount ? (b.ratingSum || 0) / b.ratingCount : 0;
      if (request.budgetMode === "about" && request.budgetMaxVnd != null) {
        const priceOf = (product: Product) =>
          chooseIvoryOffer(product, request)?.priceVnd ?? product.price;
        const gapA = Math.abs(priceOf(a) - request.budgetMaxVnd);
        const gapB = Math.abs(priceOf(b) - request.budgetMaxVnd);
        if (gapA !== gapB) return gapA - gapB;
      }
      if (ratingB !== ratingA) return ratingB - ratingA;
      return a.price - b.price;
    });
}

export function ivoryLocaleName(product: Product, locale: Locale) {
  return product.names[locale] || product.names.en || product.names.vi;
}
