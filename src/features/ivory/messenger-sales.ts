import type { Locale } from "@/i18n/config";
import type { IvoryProductCard, IvoryCity } from "./types";
import { foldIvoryText, parseIvoryBudgetRequest, type IvoryBudgetMode } from "./intent";
import { parseIvorySearch, type IvorySearchRequest } from "./search";
import { isProductSizeId } from "@/lib/product-sizes";

export const salesCopy = {
  vi: { ask: "Mình là Ivory, rất vui được giúp bạn! Bạn chọn hoa cho dịp nào và ngân sách khoảng bao nhiêu ạ?", timing: "Nhân viên sẽ xác nhận thời gian giao bạn yêu cầu.", order: "Xem & đặt hoa", filters: "Đổi bộ lọc", staff: "Gặp nhân viên", selected: "Đây là mẫu bạn chọn. Hãy chọn kích thước phù hợp.", missing: "Bạn chọn mẫu nào? Hãy cho mình biết số thứ tự hoặc mã sản phẩm.", next: "Bạn muốn xem thêm mẫu hoặc đổi bộ lọc?" },
  en: { ask: "I’m Ivory. I’d love to help. What is the occasion and approximate budget?", timing: "Our florist will confirm your requested delivery time.", order: "View & order", filters: "Edit filters", staff: "Talk to staff", selected: "Here is your chosen design. Choose the size you prefer.", missing: "Which design? Please tell me its number or product code.", next: "Would you like other designs or to change your filters?" },
  ru: { ask: "С удовольствием помогу! Для какого случая нужны цветы и какой примерно бюджет?", timing: "Флорист подтвердит желаемое время доставки.", order: "Смотреть и заказать", filters: "Изменить фильтры", staff: "Связь с сотрудником", selected: "Вот выбранный вами вариант. Выберите размер.", missing: "Какой вариант вы выбрали? Укажите номер или код товара.", next: "Показать другие варианты или изменить фильтры?" },
  ko: { ask: "도와드릴게요! 어떤 행사인지, 예산은 얼마인지 알려주세요.", timing: "요청하신 배송 시간은 플로리스트가 확인해 드립니다.", order: "상품 보기 및 주문", filters: "필터 변경", staff: "직원 연결", selected: "선택하신 디자인입니다. 원하는 크기를 선택하세요.", missing: "어떤 디자인인가요? 번호 또는 상품 코드를 알려주세요.", next: "다른 디자인을 보시거나 필터를 변경하시겠어요?" },
  zh: { ask: "很乐意帮您！请问是什么场合，预算大概是多少？", timing: "花艺师会确认您希望的配送时间。", order: "查看并订购", filters: "修改筛选", staff: "联系店员", selected: "这是您选择的款式，请选择合适的尺寸。", missing: "您选择哪一款？请告诉我编号或商品编码。", next: "想看其他款式或修改筛选条件吗？" },
} satisfies Record<Locale, Record<string, string>>;

const orderPhrases = /\b(?:dat hoa|mua hoa|muon hoa|can hoa|alo shop|order flowers?|buy flowers?|need flowers?|want flowers?|order a bouquet)\b|заказ(?:ать|ываю) цвет|купить цвет|꽃.*주문|주문.*꽃|订花|买花|订购鲜花/iu;
const timingPhrases = /\b(?:giao|deliver(?:y)?|ship(?:ping)?|tomorrow|today|mai|hom nay|sang mai|chieu mai)\b|достав|завтра|сегодня|배송|내일|오늘|配送|送货|明天|今天/iu;
const feeQuery = /\b(?:phi giao|phi ship|cuoc ship|shipping fee|delivery fee|delivery cost|how much.*deliver)\b|стоимость доставки|배송비|运费|配送费/iu;
const timeDetail = /\b(?:\d{1,2}[:h]\d{0,2}|\d{1,2}\s*(?:gio|am|pm)|tomorrow|today|mai|hom nay|thu (?:hai|ba|tu|nam|sau|bay)|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|завтра|сегодня|\d{1,2}\s*час|내일|오늘|\d{1,2}\s*시|明天|今天|\d{1,2}\s*点/iu;
const refinement = /\b(?:doi|thay|them|khac|instead|change|make it|rather|only|more|less)\b|друг|вместо|поменя|바꿔|변경|换|改/iu;
const noPrior = /\b(?:new order|another order|don moi|bat dau lai|start over)\b|новый заказ|새 주문|新订单/iu;

/** A time, date, SKU or house number is not a budget. Prefer explicit money, or a standalone/budget-cued amount. */
export function messengerBudget(text: string): { amount: number; mode: IvoryBudgetMode } | undefined {
  const folded = foldIvoryText(text).normalize("NFC").replace(/\bsf-[a-z0-9-]+\b/g, "");
  const amountPattern = "(\\d{1,3}(?:[., ]\\d{3})+|\\d+(?:[.,]\\d+)?)";
  const match = folded.match(new RegExp(amountPattern + "\\s*(million|trieu|nghin|ngan|vnd|₫|dong|万|만|млн|тыс|tr|k|m|d)(?![a-z0-9])", "iu"));
  const budgetCue = /\b(?:budget|under|below|around|about|up to|maximum|max|ngan sach|duoi|khoang|tam|toi da|khong qua)\b|бюджет|около|до(?=\s*\d)|예산|이하|预算|以内|以下/iu;
  let numeric = match?.[1];
  const unit = match?.[2] || "";
  if (!numeric && /(?:\b(?:usd|eur|krw|rub|cny|jpy|dollars?|euros?)\b|[$€¥₩₽])/.test(folded)) return undefined;
  if (!numeric && budgetCue.test(folded)) {
    const cue = folded.match(budgetCue);
    if (cue?.index != null) numeric = folded.slice(cue.index + cue[0].length).match(new RegExp("^\\s*[:=]?\\s*" + amountPattern))?.[1];
  }
  if (!numeric && /^\s*\d[\d., ]*\s*$/.test(folded)) numeric = folded.trim();
  if (!numeric) return undefined;
  const normalized = /^\d{1,3}(?:[., ]\d{3})+$/.test(numeric) ? numeric.replace(/[., ]/g, "") : numeric.replace(",", ".");
  let amount = Number(normalized);
  if (!Number.isFinite(amount)) return undefined;
  if (/^(?:million|trieu|tr|m|млн)$/.test(unit)) amount *= 1000000;
  else if (/^(?:k|nghin|ngan|тыс)$/.test(unit)) amount *= 1000;
  else if (/^(?:万|만)$/.test(unit)) amount *= 10000;
  else if (!unit && amount < 1000) amount *= 1000;
  if (amount < 50000 || amount > 20000000) return undefined;
  const previous = parseIvoryBudgetRequest(folded);
  return { amount: Math.round(amount), mode: previous?.mode ?? (/around|about|khoang|около|大约|정도/.test(folded) ? "about" : "max") };
}

export function hasCatalogCriteria(r: IvorySearchRequest) {
  return Boolean(r.sku || r.budgetMaxVnd || r.flower || r.color || r.accent || r.occasion || r.style || r.productType || r.size);
}

export function selectedMessengerCard(text: string, cards: IvoryProductCard[]) {
  const folded = foldIvoryText(text).normalize("NFC");
  const sku = folded.match(/\bsf-[a-z0-9-]+\b/)?.[0];
  if (sku) return cards.find(card => card.sku.toLowerCase() === sku);
  const index = folded.match(/\b(?:mau|so|option|design|number|no\.?)\s*([1-5])\b|^(?:[1-5])$|(?:第|款)\s*([1-5])|([1-5])\s*(?:번|번째)|вариант\s*([1-5])/iu);
  let ordinal = index ? Number(index[1] || index[2] || index[3] || index[4] || index[0]) : 0;
  const words = [
    /\b(?:first|dau tien|thu nhat)\b|перв|첫 번째|第一/,
    /\b(?:second|thu hai|thu 2)\b|втор|두 번째|第二/,
    /\b(?:third|thu ba|thu 3)\b|трет|세 번째|第三/,
    /\b(?:fourth|thu tu|thu 4)\b|четвер|네 번째|第四/,
    /\b(?:fifth|thu nam|thu 5)\b|пят|다섯 번째|第五/,
  ];
  if (!ordinal) ordinal = words.findIndex(pattern => pattern.test(folded)) + 1;
  return ordinal >= 1 && ordinal <= 5 ? cards[ordinal-1] : undefined;
}

export function salesRequest(text: string, previous?: IvorySearchRequest, cards: IvoryProductCard[] = [], activeCity: IvoryCity = "danang") {
  const request = parseIvorySearch(text);
  const budget = messengerBudget(text);
  request.budgetMaxVnd = budget?.amount;
  request.budgetMode = budget?.mode;
  const folded = foldIvoryText(text).normalize("NFC");
  const prior = previous?.city === (request.city ?? activeCity) && !noPrior.test(folded) ? previous : undefined;
  const timing = timingPhrases.test(folded) && timeDetail.test(folded);
  const explicitChoose = /\b(?:mau|option|design|chon|choose|like|thich|so|number)\b|выбира|нрав|선택|좋아|选择|喜欢|款/iu.test(folded);
  const selected = prior && (!(timing || timingPhrases.test(folded)) || explicitChoose || request.sku) ? selectedMessengerCard(text, cards) : undefined;
  if (selected) {
    request.sku = selected.sku || undefined;
    // A card's new size is handled by the existing relative-size logic.
  }
  const order = orderPhrases.test(folded);
  const onlyRefinement = prior && !request.sku && !request.city && !feeQuery.test(folded) &&
    (refinement.test(folded) || (hasCatalogCriteria(request) && !order && !request.productType && !request.occasion &&
      Number(Boolean(request.flower)) + Number(Boolean(request.color)) + Number(Boolean(request.accent)) + Number(Boolean(budget)) + Number(Boolean(request.style)) === 1));
  const merge = selected || onlyRefinement || (prior && timing && !feeQuery.test(folded) && !hasCatalogCriteria(request));
  const merged = merge ? {...prior, ...Object.fromEntries(Object.entries(request).filter(([, value]) => value !== undefined)), text} as IvorySearchRequest : request;
  // A changed search must not keep a product SKU or exclusions from an earlier choice.
  if (onlyRefinement) { delete merged.sku; delete merged.excludeSlugs; }
  if (selected) { delete merged.excludeSlugs; delete merged.size; }
  const feeRequested = feeQuery.test(folded);
  const feeOnly = feeRequested && !merged.sku && !merged.flower && !merged.color && !merged.accent && !merged.style && !merged.occasion && !merged.productType && !order;
  if (feeOnly) { delete merged.budgetMaxVnd; delete merged.budgetMode; }
  return {request: merged, selected: selected || undefined, timing, order, catalog: hasCatalogCriteria(merged), feeOnly, feeRequested};
}

export function cardSize(card: IvoryProductCard) {
  try {
    const size = new URL(card.href, "https://sistersflowers.vn").searchParams.get("size");
    return size && isProductSizeId(size) ? size : undefined;
  } catch { return undefined; }
}

export const moreDesignCopy = {
  vi: "Mẫu khác", en: "Other designs", ru: "Другие варианты", ko: "다른 디자인", zh: "其他款",
} satisfies Record<Locale, string>;
export const moreDesignPayload = (locale: Locale) => "IVORY_MORE_V1:" + locale;
export function moreDesignPostbackText(payload: unknown) {
  if (typeof payload !== "string") return undefined;
  const m = payload.match(/^IVORY_MORE_V1:(vi|en|ru|ko|zh)$/);
  return m ? moreDesignCopy[m[1] as Locale] : undefined;
}

const STAFF_POSTBACK = "IVORY_STAFF_V1:";
export function salesStaffPayload(locale: Locale, card: IvoryProductCard) {
  const sku = card.sku.toUpperCase();
  if (!/^SF-[A-Z0-9-]{2,40}$/.test(sku)) return undefined;
  return STAFF_POSTBACK + locale + ":" + sku + ":" + (cardSize(card) || "fixed");
}
export function salesStaffPostbackText(payload: unknown) {
  if (typeof payload !== "string" || !payload.startsWith(STAFF_POSTBACK)) return undefined;
  const m = payload.match(/^IVORY_STAFF_V1:(vi|en|ru|ko|zh):(SF-[A-Z0-9-]{2,40}):(sm|md|lg|fixed)$/);
  if (!m) return undefined;
  const locale = m[1] as Locale;
  return salesCopy[locale].staff + " · " + m[2] + (m[3] === "fixed" ? "" : " · " + m[3]!.toUpperCase());
}
