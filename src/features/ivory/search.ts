import type { Locale } from "@/i18n/config";
import type { Product } from "@/data/products";
import type { IvoryCatalogProduct } from "./catalog-dto";
import { ATTRIBUTE_LOCALE_NAMES } from "@/lib/attribute-locales";
import { accentToColorSlug } from "@/lib/catalog-ai/taxonomy";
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
  accent?: string;
  occasion?: string;
  style?: string;
  productType?: string;
  size?: ProductSizeId;
  excludeSlugs?: string[];
  deliveryTimingRequested?: boolean;
  text: string;
};

const FLOWER_SYNONYMS: Record<string, string[]> = {
  rose: ["rose", "roses", "hoa hong", "роза", "розы", "роз", "장미", "玫瑰"],
  lily: ["lily", "lilies", "hoa ly", "hoa li", "loa ken", "лилия", "лилии", "백합", "百合"],
  tulip: ["tulip", "tulips", "hoa tulip", "hoa uat kim huong", "тюльпан", "튤립", "郁金香"],
  sunflower: ["sunflower", "sunflowers", "huong duong", "подсолнух", "해바라기", "向日葵"],
  orchid: ["orchid", "orchids", "lan", "hoa lan", "орхидея", "орхиде", "난초", "兰花"],
  carnation: ["carnation", "carnations", "cam chuong", "гвоздика", "гвоздик", "카네이션", "康乃馨"],
  hydrangea: ["hydrangea", "hydrangeas", "cam tu cau", "гортензия", "гортензи", "수국", "绣球"],
  gerbera: ["gerbera", "gerberas", "dong tien", "гербера", "거베라", "非洲菊"],
  chrysanthemum: ["chrysanthemum", "chrysanthemums", "hoa cuc", "хризантема", "хризантем", "국화", "菊花"],
  "baby-breath": ["baby's breath", "baby breath", "hoa baby", "гипсофила", "안개꽃", "满天星"],
  eucalyptus: ["eucalyptus", "bach dan", "khuynh diep", "эвкалипт", "유칼립투스", "尤加利"],
  "mixed-flowers": ["mixed flowers","mixed flower","flower mix","mixed bouquet","hoa mix","hoa hon hop","микс цветов","смешанные цветы","혼합 꽃","혼합꽃","混合花材","混合鲜花"],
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
  congratulations: ["congratulations", "opening ceremony", "grand opening", "khai truong", "chuc mung", "chúc mừng", "поздрав", "축하", "祝贺"],
  graduation: ["graduation", "tot nghiep", "tốt nghiệp", "выпуск", "졸업", "毕业"],
  wedding: ["wedding", "cuoi", "cưới", "свадьб", "결혼", "婚礼"],
  condolences: ["condolence", "condolences", "funeral", "funerals", "chia buon", "chia buồn", "соболезн", "조의", "慰问"],
  christmas: ["christmas", "giang sinh", "giáng sinh", "рождеств", "크리스마스", "圣诞"],
  everyday:["everyday","just because","hang ngay","thuong ngay","без повода","на каждый день","일상","평소","日常"],
  hotel:["hotel gifts","hotel flowers","hoa khach san","гостиниц","호텔 꽃","酒店鲜花"],
  premium:["premium occasion","premium gifts","qua tang cao cap","премиум подарок","프리미엄 선물","高端礼品"],
};

// Use the actual active shop style attribute slugs, not retired tag-style filters.
const STYLE_SYNONYMS:Record<string,string[]>={
  romantic:["romantic","romantic style","phong cach lang man","lang man","романтич","로맨틱","浪漫"],
  elegant:["elegant","elegant style","thanh lich","элегант","우아한","优雅"],
  minimalist:["minimalist","minimal","toi gian","минимал","미니멀","极简"],
  luxury:["luxury","luxurious","sang trong","роскош","люкс","럭셔리","奢华"],
  natural:["natural","wildflower","wildflowers","wild flowers","tu nhien","натуральн","내추럴","自然风"],
  modern:["modern","hien dai","современн","모던","现代"],
  classic:["classic","co dien","классическ","클래식","经典"],
};
const MOOD_SYNONYMS:Record<string,string[]>={
  blush:["blush","blush palette","blush mood","soft blush","hong phan","tong hong phan","hong diu","пудровая палитра","пудровый тон","Румянец","블러쉬 톤","블러시","腮红色调","腮红粉"],
  rose:["deep rose","deep rose mood","rose palette","rose mood","tong do tram","tong do dam","hong dam","тёмно-розовая палитра","глубокий розовый тон","Глубокий розовый","딥 로즈 톤","딥 로즈","深玫瑰色调","深玫红"],
  ivory:["ivory mood","ivory palette","ivory tone","ivory flowers","ivory colour","ivory color","tong ivory","tong kem nga","nga","palitra slonovoy kosti","палитра слоновой кости","айвори тон","Слоновая кость","아이보리 톤","아이보리","象牙色调","象牙白"],
  sage:["sage","sage green","sage tone","sage mood","tong sage","xanh sage","шалфейный тон","Шалфей","세이지 톤","세이지","鼠尾草色调","鼠尾草绿"],
};
// Known locale names are kept by the storefront taxonomy. Add them once so
// free text follows the same flower, colour and style labels as the shop.
function addTaxonomyLabels(table:Record<string,string[]>,skipViPink=false){
  for(const [slug,words] of Object.entries(table)){
    const labels=ATTRIBUTE_LOCALE_NAMES[slug];
    if(!labels)continue;
    for(const [locale,label] of Object.entries(labels)){
      if(locale==="vi"&&skipViPink&&slug==="pink")continue; // hoa hồng ≠ màu hồng
      if(typeof label==="string"&&label.trim()&&!words.includes(label))words.push(label);
    }
  }
}
addTaxonomyLabels(FLOWER_SYNONYMS);
addTaxonomyLabels(COLOR_SYNONYMS,true);
addTaxonomyLabels(STYLE_SYNONYMS);

const TYPE_SYNONYMS: Record<string, string[]> = {
  bouquet: ["bouquet", "bouquets", "bo hoa", "bó hoa", "букет", "꽃다발", "花束"],
  "flower-basket": ["basket", "baskets", "gio hoa", "giỏ hoa", "корзин", "바구니", "花篮"],
  "christmas-tree": ["christmas tree", "cay thong", "cây thông", "ёлка", "트리", "圣诞树"],
  "stand-tray":["flower tray stand","tray stand","ke hoa khay","khay hoa","стойка с подносом","트레이 화환","托盘花架"],
  "stand-congrats": ["congratulatory stand", "congratulatory stands", "opening stand", "grand opening stand", "congratulations stand", "ke hoa chuc mung", "ke hoa khai truong", "цветочная стойка", "축하 화환", "庆典花架"],
  "stand-funeral": ["condolence stand", "condolence stands", "funeral stand", "funeral stands", "ke hoa chia buon", "ke hoa vieng", "траурный венок", "근조 화환", "悼念花圈"],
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

const phraseMatchers=new Map<string,(text:string)=>boolean>();
function phraseMatcher(phrase:string) {
  const cached=phraseMatchers.get(phrase);
  if(cached)return cached;
  const folded=foldIvoryText(phrase).normalize("NFC");
  const matcher=!folded ? ()=>false : /[\p{Script=Han}\p{Script=Hangul}]/u.test(folded)
    ? (value:string)=>value.includes(folded)
    : (() => {
        const escaped = folded.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const suffix=/\p{Script=Cyrillic}/u.test(folded)?"\\p{Script=Cyrillic}*":"";
        const bounded=new RegExp("(?:^|[^\\p{L}\\p{N}])"+escaped+suffix+"(?:$|[^\\p{L}\\p{N}])","u");
        return (value:string)=>bounded.test(value);
      })();
  // Phrase inputs are static catalogue synonym labels; bounded anyway.
  if(phraseMatchers.size<512)phraseMatchers.set(phrase,matcher);
  return matcher;
}
function includesPhrase(text:string,phrase:string) {
  return phraseMatcher(phrase)(foldIvoryText(text).normalize("NFC"));
}

function findSynonym(text: string, table: Record<string, string[]>) {
  const folded = foldIvoryText(text).normalize("NFC");
  for (const [slug, phrases] of Object.entries(table)) {
    if (phrases.some((phrase) => phraseMatcher(phrase)(folded))) {
      return slug;
    }
  }
  return undefined;
}


/** Vietnamese "màu hồng" describes pink, not necessarily roses. Preserve legacy
 * bare "Hồng" titles and bare rose requests only if no other flower is named. */
function flowerTokens(text: string) {
  const folded=foldIvoryText(text).normalize("NFC");
  const direct=Object.entries(FLOWER_SYNONYMS)
    .filter(([,words])=>words.some(word=>phraseMatcher(word)(folded)))
    .map(([slug])=>slug);
  const withoutPink=folded.replace(/\bmau hong\b/g,"").trim();
  if(!direct.length && /\bhong\b/.test(withoutPink)) direct.push("rose");
  return direct;
}
function findFlower(text: string) { return flowerTokens(text)[0] }

export function parseIvorySku(text: string) {
  const match = text.toUpperCase().match(/\bSF-[A-Z0-9-]{2,40}\b/);
  return match?.[0];
}

export function parseIvorySearch(text: string): IvorySearchRequest {
  const folded = foldIvoryText(text);
  const city = (Object.keys(CITY_SYNONYMS) as IvoryCity[]).find((slug) =>
    CITY_SYNONYMS[slug].some((phrase) => includesPhrase(folded, phrase) || includesPhrase(text.toLowerCase(), phrase)),
  );
  const accent = findSynonym(text, MOOD_SYNONYMS);
  // “Deep rose mood” is a palette, not a request for rose stems.
  const flowerText=accent?(MOOD_SYNONYMS[accent]||[]).slice().sort((a,b)=>b.length-a.length).reduce((value,phrase)=>value.split(foldIvoryText(phrase)).join(" "),folded):text;
  const flower = findFlower(flowerText);
  const color = findSynonym(colorInput(text), COLOR_SYNONYMS);
  const style = findSynonym(text, STYLE_SYNONYMS);
  let occasion = findSynonym(text, OCCASION_SYNONYMS);
  if(style==="romantic"&&occasion==="romance"&&/\b(?:style|phong cach)\b|стиль|스타일|风格/iu.test(folded.normalize("NFC")))occasion=undefined;
  const budget = parseIvoryBudgetRequest(text);
  return {
    sku: parseIvorySku(text),
    budgetMaxVnd: budget?.amount,
    budgetMode: budget?.mode,
    city,
    flower,
    color,
    accent,
    occasion,
    style,
    productType: findSynonym(text, TYPE_SYNONYMS),
    text,
  };
}

/** A budget-only follow-up refines the most recent catalogue request, without carrying stale fields into new queries. */
export function refineIvorySearch(current: IvorySearchRequest, previous: IvorySearchRequest | undefined, city: IvoryCity): IvorySearchRequest {
  if (!previous || previous.city !== city || current.budgetMaxVnd == null ||
      current.sku || current.flower || current.color || current.accent || current.occasion || current.style || current.productType || current.city) return current;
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

/** Primary evidence is explicit title or current, trusted main-flower analysis.
 * Attributes combine primary and secondary flowers, so they cannot prove that
 * the requested flower is predominant. A title naming a different main flower
 * overrides even conflicting analysis; keep it as a clearly labelled alternative. */
export function flowerEvidence(product: IvoryCatalogProduct, flower: string): 0|1|2|3 {
  const named=Object.values(product.names).filter((v):v is string=>typeof v==="string"&&v.length>0).map(v=>flowerTokens(v)).filter(v=>v.length>0);
  const namedMatches=named.some(v=>v.includes(flower));
  // A conflicting translation is ambiguous too. Do not show a Lily title as
  // an exact rose merely because another locale or secondary tag says rose.
  if(namedMatches&&named.every(v=>v.includes(flower)))return 3;
  if(!named.length && product.ivoryMainFlowers?.includes(flower))return 2;
  if(namedMatches||product.ivoryMainFlowers?.includes(flower)||product.ivorySecondaryFlowers?.includes(flower)||hasAttribute(product,"flower",flower))return 1;
  const tags=Object.values(product.tags).filter(Boolean).join(" ");
  return flowerTokens(tags).includes(flower)?1:0;
}
function matchesFlower(product: IvoryCatalogProduct, flower: string) {return flowerEvidence(product,flower)>0}

const COLOR_SLUGS = Object.keys(COLOR_SYNONYMS);

function colorInput(text:string) {
  // Vietnamese cẩm chướng/cẩm tú cầu are flower names, not orange (cam);
  // the leading verb tìm hoa means find flowers, not purple (tím).
  return foldIvoryText(text).replace(/\bcam (?:chuong|tu cau)\b/g,"").replace(/\btim hoa\b/g,"").normalize("NFC");
}
function colorMentioned(text: string, color: string) {
  return (COLOR_SYNONYMS[color] || [color]).some((phrase) => phraseMatcher(phrase)(colorInput(text)));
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
  return COLOR_SYNONYMS[accent] ? accent : accentToColorSlug(accent) || undefined;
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
  if (request.city && product.cityStock?.some(stock=>stock.citySlug===request.city&&!stock.available)) return false;
  if (request.sku && (product.sku || "").toUpperCase() !== request.sku) return false;
  if (request.flower && !matchesFlower(product, request.flower)) return false;
  if (request.color && !matchesColor(product, request.color)) return false;
  if (request.accent && product.accent !== request.accent) return false;
  if (request.occasion && !matchesOccasion(product, request.occasion)) return false;
  if (request.style && !matchesStyle(product, request.style)) return false;
  if (request.productType && product.productType !== request.productType) return false;
  if (!withinBudget(product, options?.ignoreBudget ? {...request,budgetMaxVnd:undefined} : request)) return false;
  return true;
}

export function productMatchesExactSearch(product: Product, request: IvorySearchRequest) {
  if (!productMatchesSearch(product, request)) return false;
  if (!request.sku && request.flower && flowerEvidence(product, request.flower)<2) return false;
  return true;
}

/** Calculate flower evidence, size-price and rating once per candidate, not inside O(n log n) sort. */
export function rankIvoryProducts<T extends Product>(products:T[],request:IvorySearchRequest):T[] {
  return products.flatMap(product=>{
    if(!productMatchesExactSearch(product,request))return [];
    const offer=chooseIvoryOffer(product,request);
    return [{
      product,evidence:request.flower?flowerEvidence(product,request.flower):0,
      rating:product.ratingCount?(product.ratingSum||0)/product.ratingCount:0,
      gap:request.budgetMode==="about"&&request.budgetMaxVnd!=null
        ? Math.abs((offer?.priceVnd??product.price)-request.budgetMaxVnd):0,
    }];
  }).sort((a,b)=>b.evidence-a.evidence||a.gap-b.gap||b.rating-a.rating||a.product.price-b.product.price||
    a.product.slug.localeCompare(b.product.slug)).map(x=>x.product);
}

/** Only relax flower prominence, not the actual type, color, occasion or budget.
 * Above-budget alternatives are a separate fallback only if no offer fits. */
export function rankIvoryAlternatives<T extends Product>(products:T[],request:IvorySearchRequest,exactSlugs:Set<string>):T[] {
  if(request.sku)return [];
  return products.filter(p=>!exactSlugs.has(p.slug)&&productMatchesSearch(p,request)&&
    Boolean(request.flower)&&flowerEvidence(p,request.flower!)===1)
    .sort((a,b)=>(chooseIvoryOffer(a,request)?.priceVnd??a.price)-(chooseIvoryOffer(b,request)?.priceVnd??b.price)||a.slug.localeCompare(b.slug));
}

export function ivoryLocaleName(product: Product, locale: Locale) {
  return product.names[locale] || product.names.en || product.names.vi;
}
