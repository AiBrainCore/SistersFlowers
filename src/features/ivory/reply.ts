import { formatVnd, type Product } from "@/data/products";
import type { Locale } from "@/i18n/config";
import { isLocale } from "@/i18n/config";
import { listIvoryDiscoveryCatalog, withIvoryReadDeadline } from "./catalog-read";
import type { IvoryPhase } from "./timing";
import { getDeliveryEngineSettings } from "@/lib/delivery-engine/settings";
import { storeCodeForCitySlug } from "@/lib/local-stores";
import { sizeLabel } from "@/lib/product-sizes";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { ivoryCityName, ivoryCopy } from "./copy";
import { detectIvoryIntent } from "./intent";
import {
  chooseIvoryOffer,
  ivoryLocaleName,
  parseIvorySearch,
  productMatchesSearch,
  rankIvoryProducts,
  rankIvoryAlternatives,
  flowerEvidence,
  refineIvorySearch,
  type IvorySearchRequest,
} from "./search";
import type { IvoryCatalogPayload, IvoryCity, IvoryProductCard, IvoryReplyPayload } from "./types";
import { ivoryShopHref } from "./shop-link";
import { refineMessengerFollowup, sizeLimitMessage } from "./messenger-followup";
import { interpretIvoryGuide, ivoryGuide, otherCityNotice, catalogUnavailable } from "./guidance";
import { salesCopy, salesRequest } from "./messenger-sales";
import { guideHref } from "./catalog-guide";
import { parseCatalogSearchParams } from "@/lib/catalog-query";
import { serviceCopy, markIvoryOrderUrl } from "./service-hours";
import { PRODUCT_SIZES } from "@/lib/product-sizes";

function localeOf(value: string): Locale {
  return isLocale(value) ? value : "vi";
}

function fill(template: string, vars: Record<string, string>) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

function safeImage(url: string | null | undefined) {
  if (!url) return "";
  if (url.startsWith("/")) return url;
  if (url.startsWith("https://vztzjqodazcolxfcljsf.supabase.co/")) return url;
  return "";
}

export function toCard(
  product: Product,
  locale: Locale,
  city: IvoryCity,
  request?: Pick<IvorySearchRequest, "budgetMaxVnd" | "budgetMode" | "size">,
): IvoryProductCard {
  const store = storeCodeForCitySlug(city);
  const offer = request ? chooseIvoryOffer(product, request) : null;
  const priceVnd = offer?.priceVnd ?? product.price;
  const ratingCount = product.ratingCount || 0;
  const rating =
    ratingCount > 0
      ? `${((product.ratingSum || 0) / ratingCount).toFixed(1)} (${ratingCount})`
      : undefined;
  const size = offer?.size;
  const sizeText = size ? sizeLabel(size, locale) : undefined;
  const params = new URLSearchParams();
  if (store) params.set("store_code", store);
  if (size) params.set("size", size);
  const query = params.toString();
  return {
    slug: product.slug,
    sku: product.sku || "",
    name: ivoryLocaleName(product, locale) || product.slug,
    priceVnd,
    priceLabel: sizeText
      ? `${formatVnd(priceVnd, locale)} · ${sizeText}`
      : formatVnd(priceVnd, locale),
    sizeLabel: sizeText,
    imageUrl: safeImage(product.image),
    href: `/${locale}/shop/${product.slug}${query ? `?${query}` : ""}`,
    ratingLabel: rating,
  };
}

function cardText(card: IvoryProductCard, absolute: boolean) {
  const href = absolute ? `https://sistersflowers.vn${card.href}` : card.href;
  const sku = card.sku ? ` · ${card.sku}` : "";
  const missing = card.unavailable ? ` · ${card.unavailableLabel || ""}` : "";
  return `• ${card.name}${sku} — ${card.priceLabel}${missing}\n${href}`;
}

export function catalogPayloadText(payload: IvoryCatalogPayload, absolute: boolean) {
  const lines = [payload.intro, ...payload.exact.map((card) => cardText(card, absolute))];
  if (payload.alternatives.length) {
    lines.push(payload.alternativesIntro || "");
    lines.push(...payload.alternatives.map((card) => cardText(card, absolute)));
  }
  lines.push(absolute ? `https://sistersflowers.vn${payload.viewAllHref}` : payload.viewAllHref);
  return lines.filter(Boolean).join("\n");
}

function pageReply(locale: Locale, city: IvoryCity, text: string) {
  const folded = text.toLowerCase();
  const studio = STUDIO_CONTACTS.find((item) => item.slug === city);
  if (!studio) return null;
  const wantsStudio =
    folded.includes("address") ||
    folded.includes("dia chi") ||
    folded.includes("địa chỉ") ||
    folded.includes("адрес") ||
    folded.includes("주소") ||
    folded.includes("地址") ||
    folded.includes("contact") ||
    folded.includes("lien he") ||
    folded.includes("liên hệ");
  if (wantsStudio) {
    const address = locale === "vi" ? studio.addressVi : studio.addressEn;
    return `${ivoryCityName(locale, city)}: ${address}\n/${locale}/contact?city=${city}`;
  }
  const pages: Array<[string[], string]> = [
    [["wedding", "cuoi", "cưới", "свадьб", "결혼", "婚礼"], `/${locale}/weddings`],
    [["hotel", "khach san", "khách sạn", "отел", "호텔", "酒店"], `/${locale}/hotels`],
    [["custom", "theo yeu cau", "theo yêu cầu"], `/${locale}/custom`],
    [["workshop", "воркшоп", "워크숍", "工作坊"], `/${locale}/workshops`],
    [["about", "gioi thieu", "giới thiệu"], `/${locale}/about`],
  ];
  for (const [needles, href] of pages) {
    if (needles.some((needle) => folded.includes(needle))) return href;
  }
  return null;
}

export async function buildIvoryReply(input: {
  locale: string;
  city: IvoryCity;
  text: string;
  absoluteLinks?: boolean;
  lockedCity?: boolean;
  afterHours?: boolean;
  previousSearch?: IvorySearchRequest;
  previousCards?: IvoryProductCard[];
  loadCatalog?: (city: IvoryCity) => Promise<Product[]>;
  onTiming?: (phase:IvoryPhase,ms:number,rows?:number)=>void;
}): Promise<{
  intent: ReturnType<typeof detectIvoryIntent>;
  body: string;
  handoff: boolean;
  payload?: IvoryReplyPayload;
}> {
  const locale = localeOf(input.locale);
  const copy = ivoryCopy[locale];
  const timingCopy = input.afterHours ? serviceCopy[locale].timing : salesCopy[locale].timing;
  const action = interpretIvoryGuide(input.text, locale);
  if (action.menu) {
    const payload = ivoryGuide(locale, action.menu);
    return { intent: "unknown", body: payload.prompt, handoff: false, payload };
  }
  const query = action.canonical || input.text;
  // The storefront is a sales channel too. Reuse the same proven multi-intent
  // parsing as Messenger, but allow the website customer to select either city.
  const web = !input.lockedCity && !input.absoluteLinks;
  const usesSales = input.lockedCity || web;
  const sales = usesSales ? salesRequest(query, input.previousSearch, input.previousCards || [], input.city) : undefined;
  const parsed = sales?.request || parseIvorySearch(query);
  // A guided Messenger budget is a ceiling and a target: prioritize closest real offers below it.
  if (usesSales && action.canonical && parsed.budgetMaxVnd) parsed.budgetMode = "about";
  if (input.lockedCity && parsed.city && parsed.city !== input.city) {
    return { intent: "unknown", body: otherCityNotice(locale), handoff: false, payload: ivoryGuide(locale) };
  }
  const city = input.lockedCity ? input.city : parsed.city || input.city;
  const followup = usesSales ? refineMessengerFollowup(parsed, input.previousSearch,
    sales?.selected ? [sales.selected] : input.previousCards || [], city) : undefined;
  if (followup?.limitReached) return {intent:"catalog",body:sizeLimitMessage(locale),handoff:false,payload:ivoryGuide(locale)};
  const request = { ...(followup?.request || (sales ? parsed : refineIvorySearch(parsed, input.previousSearch, city))), city };
  if (sales?.timing) request.deliveryTimingRequested = true;
  const hasTiming = Boolean(request.deliveryTimingRequested);
  const cityName = ivoryCityName(locale, city);
  let intent = followup ? "catalog" as const : detectIvoryIntent(query);
  if (sales?.catalog && intent !== "handoff") intent = "catalog";
  // A fee-only question (including an amount mentioned as a fee) is not a bouquet budget.
  if (web && sales?.feeOnly && intent !== "handoff") intent = "delivery";
  if (sales && (sales.order || (sales.timing && !sales.feeOnly)) && !sales.catalog && intent !== "handoff") {
    const payload = ivoryGuide(locale);
    const prompt = (sales.timing ? timingCopy + "\n" : "") + salesCopy[locale].ask;
    return { intent: "catalog", body: prompt, handoff: false, payload: {...payload, prompt} };
  }
  if (intent === "unknown" && (request.sku || request.flower || request.color || request.accent || request.style || request.occasion || request.productType || request.budgetMaxVnd)) intent = "catalog";
  const absolute = (href: string) => input.absoluteLinks ? (input.lockedCity ? markIvoryOrderUrl(`https://sistersflowers.vn${href}`) : `https://sistersflowers.vn${href}`) : href;

  if (intent === "handoff") {
    return { intent, body: copy.askCity, handoff: false };
  }
  if (intent === "greeting") {
    const payload = ivoryGuide(locale);
    return { intent, body: input.afterHours ? serviceCopy[locale].night : payload.prompt, handoff: false, payload };
  }
  if (intent === "delivery") {
    const settings = await getDeliveryEngineSettings();
    const km = String(Math.round(settings.baseDistanceMeters / 1000));
    const body = fill(copy.delivery, {
      city: cityName,
      km,
      base: formatVnd(settings.baseFeeVnd, locale),
      extra: formatVnd(settings.additionalKmFeeVnd, locale),
      freeFrom: formatVnd(settings.freeDeliveryThresholdVnd, locale),
    });
    return { intent, body: `${body}\n${absolute(`/${locale}/delivery?city=${city}`)}`, handoff: false };
  }

  const page = pageReply(locale, city, input.text);
  if (page && intent !== "catalog") {
    return { intent: "unknown", body: input.absoluteLinks ? page.replace(/(^|\n)(\/(?:vi|en|ru|ko|zh)\/)/g, "$1https://sistersflowers.vn$2") : page, handoff: false };
  }

  if (intent === "catalog" || request.sku) {
    const viewAllHref = ivoryShopHref(locale, city, usesSales ? request : undefined);
    let products: Product[];
    const readStarted=performance.now();
    try {
      // The production loader performs one scoped compact SQL read. The optional
      // injection is deadline-bound too, and only this read may be abandoned.
      products = input.loadCatalog
        ? await withIvoryReadDeadline(()=>input.loadCatalog!(city))
        : await listIvoryDiscoveryCatalog(city,request);
      input.onTiming?.("catalog_read",performance.now()-readStarted,products.length);
    } catch {
      input.onTiming?.("catalog_read",performance.now()-readStarted);
      console.error("[ivory] catalog read unavailable");
      // A truthful fallback is persisted by the ordinary conversation path;
      // no fake 'no matching stock' and no late assistant write from this read.
      return { intent: "catalog", body: `${catalogUnavailable(locale)}\n${absolute(viewAllHref)}`, handoff: false };
    }
    const rankStarted=performance.now();
    const salesDetails = input.lockedCity ? {
      filterHref: guideHref(locale, {...parseCatalogSearchParams(Object.fromEntries(new URL(viewAllHref, "https://sistersflowers.vn").searchParams)),q:undefined}, "type"),
      selected: Boolean(sales?.selected), timing: hasTiming,
    } : undefined;
    const exact = rankIvoryProducts(products, request).filter(p => !input.lockedCity || safeImage(p.image)).slice(0, 5);
    const selectedOffers = sales?.selected && !followup && exact.length === 1 ? PRODUCT_SIZES.flatMap(({id}) => {
      const offer = chooseIvoryOffer(exact[0]!, {...request, size:id});
      return offer ? [toCard(exact[0]!, locale, city, {...request,size:id})] : [];
    }) : [];
    // For a fixed-size product (or no valid alternate sizes), keep its real single card.
    const exactCards = selectedOffers.length ? selectedOffers : exact.map(product => toCard(product, locale, city, request));
    const webFeeNote: Record<Locale, string> = {
      vi: "Phí giao được tính theo địa chỉ khi đặt hàng.",
      en: "Delivery is calculated from the address at checkout.",
      ru: "Стоимость доставки рассчитывается по адресу при оформлении заказа.",
      ko: "배송비는 주문 시 입력한 주소를 기준으로 계산됩니다.",
      zh: "配送费将根据下单时填写的地址计算。",
    };
    const timingSuffix = (hasTiming ? "\n" + timingCopy : "") + (web && sales?.feeRequested ? "\n" + webFeeNote[locale] : "");
    const askedForSpecific =
      Boolean(request.sku || request.flower || request.color || request.accent || request.occasion || request.style || request.productType || request.budgetMaxVnd || request.size || request.excludeSlugs?.length);
    const exactSlugs=new Set(exact.map(p=>p.slug));
    const renderable=(p:typeof products[number])=>!input.lockedCity||Boolean(safeImage(p.image));
    const secondary=rankIvoryAlternatives(products,request,exactSlugs).filter(renderable).slice(0,Math.max(0,5-exact.length));
    // A hard budget remains a hard budget for exact and secondary alternatives.
    // If none fit, show actual above-budget choices as explicitly labelled alternatives only.
    const aboveBudget = exact.length===0 && secondary.length===0 && askedForSpecific && request.budgetMaxVnd!=null && !request.sku
      ? products.filter(p=>renderable(p)&&productMatchesSearch(p,{...request,budgetMaxVnd:undefined})&&
          !productMatchesSearch(p,request))
        .sort((a,b)=> (request.flower?flowerEvidence(b,request.flower)-flowerEvidence(a,request.flower):0) ||
          (chooseIvoryOffer(a,{...request,budgetMaxVnd:Number.MAX_SAFE_INTEGER,budgetMode:"max"})?.priceVnd??a.price)-(chooseIvoryOffer(b,{...request,budgetMaxVnd:Number.MAX_SAFE_INTEGER,budgetMode:"max"})?.priceVnd??b.price))
        .slice(0,5):[];
    const alternateProducts=secondary.length?secondary:aboveBudget;
    const altLabels={
      vi:{secondary:"Các mẫu có thể chứa loài hoa bạn yêu cầu nhưng không phải hoa chính hoặc chưa chắc chắn:",budget:"Những mẫu gần nhất có giá vượt ngân sách bạn nêu. Bạn không cần tăng ngân sách.",over:"Vượt ngân sách"},
      en:{secondary:"These designs may contain the requested flower as a secondary element, not necessarily the main flower:",budget:"These nearby alternatives exceed your stated budget. You do not need to spend more.",over:"Above budget"},
      ru:{secondary:"В этих вариантах желаемые цветы могут быть дополнительными, а не основными:",budget:"Эти близкие варианты дороже указанного бюджета. Увеличивать бюджет не обязательно.",over:"Выше бюджета"},
      ko:{secondary:"이 상품에는 원하시는 꽃이 보조 꽃으로 들어갈 수 있으며 주 꽃인지 확실하지 않아요:",budget:"가까운 대안이지만 말씀하신 예산을 초과해요. 예산을 늘릴 필요는 없어요.",over:"예산 초과"},
      zh:{secondary:"这些款式可能含有所需花材，但不一定是主花：",budget:"以下相近款式超出您之前的预算，不必提高预算。",over:"超出预算"},
    } as const;
    const alternatives=alternateProducts.map(p=>{
      const card=toCard(p,locale,city,aboveBudget.length?{...request,budgetMaxVnd:Number.MAX_SAFE_INTEGER,budgetMode:"max"}:request);
      return aboveBudget.length?{...card,priceLabel:card.priceLabel+" · "+altLabels[locale].over}:card;
    });
    input.onTiming?.("catalog_rank",performance.now()-rankStarted);
    if (exact.length === 0 && alternatives.length === 0) {
      const intro = askedForSpecific ? fill(copy.catalogNoExact, { city: cityName }) : fill(copy.catalogEmpty, { city: cityName });
      const payload: IvoryCatalogPayload = { kind: "catalog", intro: intro + timingSuffix, exact: [], alternatives: [], viewAllHref, viewAllLabel: copy.viewAll, viewProductLabel: copy.viewProduct, search: { ...request, city, text: "" }, sales: salesDetails };
      return { intent: "catalog", body: catalogPayloadText(payload, Boolean(input.absoluteLinks)), handoff: false, payload };
    }
    const payload: IvoryCatalogPayload = {
      kind: "catalog",
      intro:
        exact.length > 0
          ? (sales?.selected ? salesCopy[locale].selected : fill(copy.catalogIntro, { city: cityName })) + timingSuffix
          : fill(copy.catalogNoExact, { city: cityName }) + timingSuffix,
      exact: exactCards,
      alternativesIntro: secondary.length ? altLabels[locale].secondary : aboveBudget.length ? altLabels[locale].budget : undefined,
      alternatives,
      viewAllHref,
      viewAllLabel: copy.viewAll,
      viewProductLabel: copy.viewProduct,
      search: { ...request, city, text: "" },
      sales: salesDetails,
    };
    return {
      intent: "catalog",
      body: catalogPayloadText(payload, Boolean(input.absoluteLinks)),
      handoff: false,
      payload,
    };
  }

  return { intent, body: copy.unknown, handoff: false, payload: ivoryGuide(locale) };
}
