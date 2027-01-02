import type { IvoryCatalogPayload } from "./types";
import type { Locale } from "@/i18n/config";
import { moreDesignCopy, moreDesignPayload, salesCopy, salesStaffPayload } from "./messenger-sales";
import { markIvoryOrderUrl } from "./service-hours";
import { ivoryGuide } from "./guidance";
import { purchaseCopy, purchaseSelectPayload } from "./purchase";

const SITE = "https://sistersflowers.vn";
const IMAGE_ORIGINS = new Set([SITE, "https://vztzjqodazcolxfcljsf.supabase.co"]);
const SHOP_PATH = /^\/(vi|en|ru|ko|zh)\/shop$/;
const GUIDE_PATH = /^\/(vi|en|ru|ko|zh)\/ivory-guide$/;
const PRODUCT_PATH = /^\/(vi|en|ru|ko|zh)\/shop\/[^/]+$/;

function short(text: string, limit: number) {
  return Array.from(text).slice(0, limit).join("");
}

function trustedUrl(value: string, origins: Set<string>) {
  try {
    const url = new URL(value, SITE);
    if (url.protocol !== "https:" || !origins.has(url.origin) || url.username || url.password) return undefined;
    return url;
  } catch {
    return undefined;
  }
}

const shopOrigins = new Set([SITE]);
function shopUrl(value: string, product: boolean) {
  const url = trustedUrl(value, shopOrigins);
  if (!url) return undefined;
  if (product) {
    if (!PRODUCT_PATH.test(url.pathname) || url.searchParams.get("store_code") !== "SF-DANANG") return undefined;
  } else {
    if (!SHOP_PATH.test(url.pathname) || url.searchParams.get("city") !== "danang") return undefined;
  }
  if (url.searchParams.get("city") === "dalat" || url.searchParams.get("store_code") === "SF-DALAT") return undefined;
  return markIvoryOrderUrl(url.href);
}

function filterUrl(value: string | undefined) {
  const url = value ? trustedUrl(value, shopOrigins) : undefined;
  if (!url || !GUIDE_PATH.test(url.pathname) || url.searchParams.get("city") !== "danang" || url.searchParams.get("store_code") === "SF-DALAT") return undefined;
  return markIvoryOrderUrl(url.href);
}
type CatalogButton = {type: "web_url"; title: string; url: string; webview_height_ratio: "full"} | {type: "postback"; title: string; payload: string; url?: undefined; webview_height_ratio?: undefined};
function webButton(title: string, url: string) {
  return { type: "web_url" as const, title: short(title, 20), url, webview_height_ratio: "full" as const };
}

export function compactMessengerCatalog(payload: IvoryCatalogPayload) {
  const url = shopUrl(payload.viewAllHref, false);
  const chosen = payload.purchase ? payload.exact.map(card=>[card.name+" — "+card.priceLabel,shopUrl(card.href,true)].filter(Boolean).join("\n")) : [];
  return [payload.intro,...chosen,payload.alternatives.length ? payload.alternativesIntro : undefined, payload.purchase&&chosen.length?undefined:url].filter(Boolean).join("\n");
}

const alternativeLabels = { vi: "Gợi ý khác", en: "Alternative", ru: "Альтернатива", ko: "다른 추천", zh: "备选" };

/** Official Messenger generic template: five real products, no visible raw URLs. */
export function messengerCatalogMessage(payload: IvoryCatalogPayload) {
  const browse = shopUrl(payload.viewAllHref, false);
  if (!browse) return undefined;
  const alternate = !payload.exact.length;
  const locale = new URL(browse).pathname.split("/")[1] as keyof typeof alternativeLabels;
  const sales = payload.sales ? salesCopy[locale] : undefined;
  const filters = filterUrl(payload.sales?.filterHref);
  const elements = (alternate ? payload.alternatives : payload.exact).filter(card => !card.unavailable).flatMap((card, index) => {
    const url = shopUrl(card.href, true);
    if (!url) return [];
    const image = card.imageUrl ? trustedUrl(card.imageUrl, IMAGE_ORIGINS)?.href : undefined;
    if (!image) return [];
    const subtitle = alternate ? `${card.priceLabel} · ${alternativeLabels[locale]}` : card.priceLabel;
    const staff = sales ? salesStaffPayload(locale,card) : undefined;
    const buttons: CatalogButton[] = sales && filters
      ? [webButton(sales.order,url)]
      : [webButton(payload.viewProductLabel,url),webButton(payload.viewAllLabel,browse)];
    if (sales && staff) buttons.push({type:"postback",title:short(sales.staff,20),payload:staff});
    const select = sales ? purchaseSelectPayload(card) : undefined;
    if(select && buttons.length<3 && (!payload.purchase||payload.purchase.stage==="size")) buttons.push({type:"postback",title:short(payload.purchase?purchaseCopy[locale].chooseSize:purchaseCopy[locale].choose,20),payload:select});
    return [{
      title: short(sales ? (index + 1) + ". " + card.name : card.name, 80),
      subtitle: short(subtitle, 80),
      image_url: image,
      default_action: { type: "web_url" as const, url, webview_height_ratio: "full" as const },
      buttons,
    }];
  }).slice(0, 5);
  if (!elements.length) {
    const selected=payload.purchase && payload.exact.length===1?shopUrl(payload.exact[0]!.href,true):undefined;
    return { attachment: { type: "template", payload: { template_type: "button", text: short(payload.intro, 640), buttons: [webButton(selected ? payload.viewProductLabel : payload.viewAllLabel, selected || browse)] } } };
  }
  return { attachment: { type: "template", payload: { template_type: "generic", image_aspect_ratio: "square", elements } } };
}

/** A single compact footer for continuing the search; no repeat of the five-item 3+2 menu. */
export function messengerSalesFooter(payload: IvoryCatalogPayload) {
  if (!payload.sales || payload.purchase || (!payload.exact.length && !payload.alternatives.length)) return undefined;
  const filters = filterUrl(payload.sales.filterHref);
  const browse = shopUrl(payload.viewAllHref,false);
  if (!filters || !browse) return undefined;
  const locale = new URL(browse).pathname.split("/")[1] as Locale;
  const copy = salesCopy[locale];
  const buttons: CatalogButton[] = [
    {type:"postback",title:short(moreDesignCopy[locale],20),payload:moreDesignPayload(locale)},
    webButton(copy.filters,filters),
    {type:"postback",title:short(copy.staff,20),payload:"IVORY_GUIDE_V1:"+ivoryGuide(locale).options[4]!.title},
  ];
  return {attachment:{type:"template",payload:{template_type:"button",text:copy.next,buttons}}};
}
