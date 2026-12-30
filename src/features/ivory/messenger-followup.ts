import type { IvoryProductCard, IvoryCity } from "./types";
import type { IvorySearchRequest } from "./search";
import { foldIvoryText } from "./intent";
import { PRODUCT_SIZES, isProductSizeId, type ProductSizeId } from "@/lib/product-sizes";

const larger = ["to hon", "lon hon", "bigger", "larger", "больше", "крупнее", "더 큰", "더 크게", "更大", "大一点"];
const smaller = ["nho hon", "be hon", "smaller", "меньше", "더 작은", "작게", "更小", "小一点"];
const moreDesigns = ["mau nao khac", "mau khac", "con mau khac", "other designs", "other options", "other bouquets", "show me more", "any others", "другие варианты", "еще варианты", "다른 꽃", "다른 디자인", "其他款", "别的款"];
const has = (text:string, phrases:string[]) => phrases.some(phrase => text.includes(foldIvoryText(phrase)));

function priorSizes(cards: IvoryProductCard[]) {
  return cards.flatMap(card => {
    try {
      const value=new URL(card.href,"https://sistersflowers.vn").searchParams.get("size");
      return value && isProductSizeId(value) ? [value] : [];
    } catch { return []; }
  });
}

/** Only explicit follow-ups inherit the same-city, recent catalogue context. */
export function refineMessengerFollowup(current: IvorySearchRequest, previous: IvorySearchRequest|undefined, previousCards: IvoryProductCard[], city: IvoryCity) {
  const text=foldIvoryText(current.text);
  const sizeChange=has(text,larger) ? "larger" : has(text,smaller) ? "smaller" : undefined;
  const more=has(text,moreDesigns);
  const validPrior=previous?.city===city ? previous : undefined;
  if ((!sizeChange && !more) || (current.city && current.city!==city)) return undefined;
  if (!validPrior && !sizeChange) return undefined;
  // Keep current explicit filters when supplied, otherwise keep the prior same-city selection.
  const merged: IvorySearchRequest = {...validPrior, ...Object.fromEntries(Object.entries(current).filter(([,value])=>value!==undefined)),city,text:current.text};
  if (sizeChange) {
    const sizes=priorSizes(validPrior ? previousCards : []);
    const order=PRODUCT_SIZES.map(x=>x.id);
    const indices=sizes.map(x=>order.indexOf(x));
    const base=indices.length ? (sizeChange==="larger"?Math.max(...indices):Math.min(...indices)) : sizeChange==="larger"?0:2;
    const target=base+(sizeChange==="larger"?1:-1);
    if (target >= order.length || target<0) return {request:merged, limitReached:true};
    // With no prior offers, select the largest/smallest actual size, rather than guessing at a relative size.
    merged.size=(indices.length ? order[target] : sizeChange==="larger"?"lg":"sm") as ProductSizeId;
    merged.productType=merged.productType || "bouquet";
    // A different size of a previously shown design is allowed.
    delete merged.excludeSlugs;
  } else if (more) {
    // The user wants new designs in the same filters rather than arbitrary flowers.
    delete merged.sku;
    merged.excludeSlugs=Array.from(new Set([...(validPrior?.excludeSlugs||[]),...previousCards.map(x=>x.slug)])).slice(-100);
  }
  return {request:merged, limitReached:false};
}

export function sizeLimitMessage(locale: string) {
  return ({
    vi:"Mẫu trước đã ở giới hạn kích thước niêm yết. Bạn có thể chọn mẫu khác hoặc nhờ nhân viên tư vấn kích thước theo yêu cầu.",
    en:"The previous flowers are already at the listed size limit. Choose another design or ask our team about custom sizing.",
    ru:"Предыдущие цветы уже достигли доступного предела размера. Выберите другой вариант или уточните индивидуальный размер у сотрудника.",
    ko:"이전 상품은 이미 표시된 크기 한계에 도달했습니다. 다른 디자인을 선택하거나 직원에게 맞춤 크기를 문의하세요.",
    zh:"之前推荐的鲜花已达到所列尺寸的上限或下限。请选择其他款式，或联系店员咨询定制尺寸。",
  } as Record<string,string>)[locale] || "Choose another design or ask our team about custom sizing.";
}
