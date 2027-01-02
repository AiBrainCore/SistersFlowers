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
  offeredPrices,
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
import { PRODUCT_SIZES, type ProductSizeId } from "@/lib/product-sizes";
import { listIvoryAddons } from "@/lib/addons";
import { addonDisplayName } from "@/lib/addon-locales";
import { addonAnswer, cardReference, catalogImageKey, dateTime, fulfilment, isThisProduct, parseRequestedSize, productReference, purchaseCopy, wantsNewDesign, type IvoryPurchase, type PurchaseReference } from "./purchase";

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

type CatalogLoader = (city: IvoryCity) => Promise<Product[]>;
type AddonLoader = typeof listIvoryAddons;

async function exactPurchaseReply(input: {
  locale: Locale; city: IvoryCity; sourceCity: IvoryCity; text: string;
  reference: PurchaseReference; previous?: IvoryPurchase; previousSearch?: IvorySearchRequest;
  selectedCard?: boolean; budget?: number; feeRequested?: boolean; afterHours?: boolean;
  absoluteLinks?: boolean; lockedCity?: boolean;
  loadCatalog?: CatalogLoader; loadAddons?: AddonLoader;
  onTiming?: (phase:IvoryPhase,ms:number,rows?:number)=>void;
}): Promise<{intent:"catalog";body:string;handoff:false;payload?:IvoryReplyPayload}> {
  const {locale,city,reference}=input, c=purchaseCopy[locale], copy=ivoryCopy[locale];
  const cityName=ivoryCityName(locale,city);
  let products: Product[];
  const readStarted=performance.now();
  try {
    // Exact SKU/slug uses the same bounded, city-scoped, read-only SQL as discovery.
    // A trusted catalog-image URL is matched against the compact published rows,
    // without fetching the pasted URL or performing arbitrary visual recognition.
    products=input.loadCatalog
      ? await withIvoryReadDeadline(()=>input.loadCatalog!(city))
      : await listIvoryDiscoveryCatalog(city,reference.image?{}:{sku:reference.sku,slug:reference.slug});
    input.onTiming?.("catalog_read",performance.now()-readStarted,products.length);
  } catch {
    input.onTiming?.("catalog_read",performance.now()-readStarted);
    return {intent:"catalog",body:catalogUnavailable(locale),handoff:false};
  }
  const rankStarted=performance.now();
  // Never substitute a similar product for an explicitly selected design.
  const matches=products.filter(p=>p.published!==false&&p.price>0&&!p.cityStock?.some(stock=>stock.citySlug===city&&!stock.available)&&
    (!reference.sku||(p.sku||"").toUpperCase()===reference.sku.toUpperCase())&&
    (!reference.slug||p.slug===reference.slug)&&
    (!reference.image||catalogImageKey(p.image)===reference.image));
  input.onTiming?.("catalog_rank",performance.now()-rankStarted);
  if(matches.length!==1) {
    const guide=ivoryGuide(locale);
    const prompt=fill(matches.length>1?c.identify:c.missing,{city:cityName});
    return {intent:"catalog",body:prompt,handoff:false,payload:{...guide,prompt}};
  }
  const product=matches[0]!;
  const offers=offeredPrices(product);
  if(!offers.length){
    const prompt=fill(c.missing,{city:cityName});
    return {intent:"catalog",body:prompt,handoff:false,payload:{...ivoryGuide(locale),prompt}};
  }
  const continuing=input.previous?.slug===product.slug && input.previous?.city===city ? input.previous : undefined;
  const budget=input.budget??continuing?.budgetMaxVnd??(input.selectedCard?input.previousSearch?.budgetMaxVnd:undefined);
  const fitting=budget==null?offers:offers.filter(o=>o.priceVnd<=budget);
  // An exact design shows its entire real ladder. Mark above-budget offers
  // explicitly; unlike discovery, don’t conceal the selected design’s sizes.
  const visible=offers;
  const spokenSize=parseRequestedSize(input.text);
  const requested=reference.size??spokenSize;
  let targetSize=requested??continuing?.size;
  if(!requested&&continuing?.size){
    const order=offers.map(o=>o.size).filter((s):s is ProductSizeId=>Boolean(s));
    const i=order.indexOf(continuing.size);
    const folded=input.text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().normalize("NFC");
    if(/\b(?:larger|bigger|to hon|lon hon)\b|крупнее|больше|더 큰|더 크게|更大|大一点/iu.test(folded)) targetSize=order[i+1]||targetSize;
    if(/\b(?:smaller|nho hon|be hon)\b|меньше|작게|더 작은|更小|小一点/iu.test(folded)) targetSize=order[i-1]||targetSize;
  }
  // Explicitly selected size is a choice, not inferred from the default catalog offer.
  // Respect a budget unless the customer explicitly chooses a displayed above-budget size.
  const candidate=targetSize?offers.find(o=>o.size===targetSize):undefined;
  // A previously explicitly selected size remains selected on the following
  // add-on/delivery replies, including an above-budget size the buyer knowingly
  // chose. A changed budget or different relative size still requires a choice.
  const retainedChoice=Boolean(continuing?.size&&continuing.size===targetSize&&budget===continuing.budgetMaxVnd);
  const chosen=candidate && (fitting.includes(candidate) || requested || retainedChoice)
    ? candidate : visible.length===1 && visible[0]?.size===undefined && fitting.includes(visible[0]) ? visible[0] : undefined;
  const unavailableSize=Boolean(requested&&(!candidate));
  const date=dateTime(input.text);
  const method=fulfilment(input.text)??continuing?.method;
  // Don't mistake a negative or positive phrase in the initial product-selection text for an addon decision.
  let addonsAnswered=continuing?.addonsAnswered||Boolean(continuing?.stage==="addons"&&(addonAnswer(input.text)||fulfilment(input.text)||date.dateKnown||date.timeKnown));
  const dateKnown=Boolean(date.dateKnown||continuing?.dateKnown);
  const timeKnown=Boolean(date.timeKnown||continuing?.timeKnown);
  const purchase:IvoryPurchase={slug:product.slug,sku:product.sku||"",city,sourceCity:input.sourceCity,
    size:chosen?.size,budgetMaxVnd:budget,addonsAnswered,method,dateKnown,timeKnown,stage:"size"};
  const lines:string[]=[];
  if(!continuing || requested || chosen?.size!==continuing.size)
    lines.push(fill(c.chosen,{name:ivoryLocaleName(product,locale)||product.slug,sku:product.sku||product.slug,city:cityName}));
  if(!fitting.length&&budget!=null) lines.push(c.overBudget);
  else if(!chosen&&fitting.length<offers.length&&budget!=null)lines.push(c.someOverBudget);
  if(chosen&&budget!=null&&chosen.priceVnd>budget&&fitting.length)lines.push(c.aboveBudget);
  if(unavailableSize)lines.push(c.notSize);
  if(!chosen) {
    purchase.stage="size";
    lines.push(visible.length===1&&!visible[0]?.size?c.fixed:c.size);
    if(visible.filter(o=>o.size).length>1)lines.push(c.fuller);
  } else {
    if(!continuing && chosen.size===undefined)lines.push(c.fixed);
    let extras: Awaited<ReturnType<AddonLoader>>=[];
    if(!addonsAnswered){
      try {
        if(input.loadAddons)extras=await withIvoryReadDeadline(()=>input.loadAddons!(),4000);
        else if(!input.loadCatalog)extras=await withIvoryReadDeadline(()=>listIvoryAddons(),4000);
      }catch{/* checkout remains authoritative */}
      extras=extras.filter(a=>a.kind==="extra"&&a.price>0);
      if(!extras.length)addonsAnswered=true;
      purchase.addonsAnswered=addonsAnswered;
    }
    if(!addonsAnswered&&extras.length){
      purchase.stage="addons";
      lines.push(fill(c.addons,{extras:extras.map(a=>addonDisplayName(a,locale)+" +"+formatVnd(a.price,locale)).join(", ")}));
      if(extras.some(a=>a.requiresNote))lines.push(c.note);
    } else if(!method) {
      purchase.stage="method";lines.push(c.method);
    } else if(!dateKnown||!timeKnown) {
      purchase.stage="date";lines.push(dateKnown?c.time:timeKnown?c.day:c.date);
    } else {
      purchase.stage="checkout";lines.push(c.ready);
    }
    // The direct link is a product URL with real size/city, not a made-up checkout session.
    // Even before the buyer answers all optional questions, they can order there.
  }
  if(method==="delivery"||input.feeRequested)lines.push(c.fee);
  if(purchase.stage==="checkout"&&method==="pickup")lines.push(c.pickup);
  if(dateKnown||timeKnown||input.afterHours||purchase.stage==="checkout")lines.push(c.timing);
  const displayOffers=chosen?[chosen]:visible;
  const cards=displayOffers.map(o=>{
    const card=toCard(product,locale,city,{size:o.size});
    return budget!=null&&o.priceVnd>budget?{...card,priceLabel:card.priceLabel+" · "+c.budgetTag}:card;
  });
  const search:IvorySearchRequest={city,sku:product.sku||undefined,budgetMaxVnd:budget,size:chosen?.size,text:""};
  const viewAllHref=ivoryShopHref(locale,city,{...search,budgetMaxVnd:undefined});
  const filterHref=ivoryShopHref(locale,city,search);
  const payload:IvoryCatalogPayload={kind:"catalog",intro:lines.join("\n"),exact:cards,alternatives:[],viewAllHref,
    viewAllLabel:copy.viewAll,viewProductLabel:c.open,search,purchase,
    sales:input.lockedCity?{selected:true,timing:dateKnown||timeKnown,filterHref:guideHref(locale,{...parseCatalogSearchParams(Object.fromEntries(new URL(filterHref,"https://sistersflowers.vn").searchParams)),q:undefined},"type")}:undefined};
  return {intent:"catalog",body:catalogPayloadText(payload,Boolean(input.absoluteLinks)),handoff:false,payload};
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
  previousPurchase?: IvoryPurchase;
  pageProduct?: string;
  photo?: boolean;
  loadAddons?: AddonLoader;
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
  const direct=productReference(query,input.pageProduct);
  const existingPurchase=input.previousPurchase;
  const directIntent=detectIvoryIntent(query.replace(/https:\/\/[^\s]+/g,"").replace(/\bSF-[A-Z0-9-]{2,40}\b/gi,""));
  const chosenCard=sales?.selected;
  const c=purchaseCopy[locale];
  // Handoff is an explicit user request. Menus and unrelated new searches must
  // not resurrect a previously selected product.
  const reference=direct.reference || (chosenCard ? cardReference(chosenCard, !!existingPurchase && existingPurchase.stage==="size") : undefined);
  if(direct.ambiguous && directIntent!=="handoff"){
    return {intent:"catalog",body:c.identify,handoff:false,payload:{...ivoryGuide(locale),prompt:c.identify}};
  }
  if(input.photo && !reference && directIntent!=="handoff"){
    // No image download, external AI or speculative SKU match.
    return {intent:"catalog",body:c.photo,handoff:false,payload:{...ivoryGuide(locale),prompt:c.photo}};
  }
  const fresh=parseIvorySearch(query);
  const newCriteria=Boolean(fresh.flower||fresh.color||fresh.accent||fresh.occasion||fresh.productType||fresh.style);
  const specificAddonReply=addonAnswer(query)&&!fresh.flower&&!fresh.accent&&!fresh.occasion&&!fresh.productType&&!fresh.style;
  const continuation=existingPurchase&&!wantsNewDesign(query)&&(!newCriteria||specificAddonReply||isThisProduct(query));
  const selectedRef=reference||(continuation&&existingPurchase?{sku:existingPurchase.sku||undefined,slug:existingPurchase.slug} as PurchaseReference:undefined);
  if(selectedRef && directIntent!=="handoff"){
    const branch=selectedRef.city||parsed.city||(continuation&&existingPurchase?.sourceCity===input.city?existingPurchase.city:input.city);
    if(input.lockedCity&&branch!==input.city)return {intent:"unknown",body:otherCityNotice(locale),handoff:false,payload:ivoryGuide(locale)};
    const referenceForReply={...selectedRef};
    return exactPurchaseReply({locale,city:branch,sourceCity:input.city,text:input.text,reference:referenceForReply,
      previous:existingPurchase,previousSearch:input.previousSearch,selectedCard:Boolean(chosenCard),budget:sales?.request.budgetMaxVnd,
      feeRequested:sales?.feeRequested,afterHours:input.afterHours,lockedCity:input.lockedCity,absoluteLinks:input.absoluteLinks,
      loadCatalog:input.loadCatalog,loadAddons:input.loadAddons,onTiming:input.onTiming});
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
