import type { Locale } from "@/i18n/config";
import type { ProductSizeId } from "@/lib/product-sizes";
import type { IvoryCity, IvoryProductCard } from "./types";
import { foldIvoryText } from "./intent";

const site = "https://sistersflowers.vn";
const mediaOrigin = "https://vztzjqodazcolxfcljsf.supabase.co";
const locales = "vi|en|ru|ko|zh";
const slugPattern = /^[a-z0-9][a-z0-9-]{0,199}$/;
export type PurchaseReference = { sku?: string; slug?: string; city?: IvoryCity; size?: ProductSizeId; image?: string };
export type PurchaseStage = "size" | "addons" | "method" | "date" | "checkout";
export type IvoryPurchase = {
  slug: string;
  sku: string;
  city: IvoryCity;
  sourceCity: IvoryCity;
  size?: ProductSizeId;
  budgetMaxVnd?: number;
  addonsAnswered?: boolean;
  method?: "delivery" | "pickup";
  dateKnown?: boolean;
  timeKnown?: boolean;
  stage: PurchaseStage;
};
function cityCode(value: string | null) {
  return value === "SF-DANANG" || value === "danang" ? "danang" : value === "SF-DALAT" || value === "dalat" ? "dalat" : undefined;
}
function parseSizeId(value: string | null): ProductSizeId | undefined {
  return value === "sm" || value === "md" || value === "lg" ? value : undefined;
}
export function canonicalProductUrl(raw: string): PurchaseReference | undefined {
  if (!raw.startsWith("/") && !/^https:\/\//i.test(raw)) return undefined;
  try {
    const u = new URL(raw, site);
    const m = new RegExp("^/(?:" + locales + ")/shop/([a-z0-9-]+)/?$").exec(u.pathname);
    if (u.origin !== site || u.username || u.password || !m || !slugPattern.test(m[1]!)) return undefined;
    const store = cityCode(u.searchParams.get("store_code"));
    const city = cityCode(u.searchParams.get("city"));
    // Conflicting city parameters are not safe evidence of a selected branch.
    if (store && city && store !== city) return undefined;
    return { slug:m[1], city:store || city, size:parseSizeId(u.searchParams.get("size")) };
  } catch { return undefined; }
}

/** No network access; only canonical URLs already used by our public catalogue. */
export function catalogImageKey(raw: string) {
  if (!raw.startsWith("/") && !/^https:\/\//i.test(raw)) return undefined;
  try {
    const u = new URL(raw, site);
    if (u.protocol !== "https:" || u.username || u.password || ![site,mediaOrigin].includes(u.origin)) return undefined;
    if (!/\.(?:jpe?g|webp|png|avif)$/i.test(u.pathname)) return undefined;
    if (u.origin === mediaOrigin && !u.pathname.startsWith("/storage/v1/object/public/")) return undefined;
    return u.origin + u.pathname;
  } catch { return undefined; }
}

export function isThisProduct(text: string) {
  const t = foldIvoryText(text).normalize("NFC");
  return /\b(?:this (?:bouquet|design|flower|one|basket|product|stand|item)|(?:bo|mau|gio|ke|san pham) (?:hoa )?nay|cai nay|like this|want this|chon mau nay|thich mau nay)\b|эт(?:от|а|у|о) (?:букет|корзин|вариант|товар)|이 (?:꽃다발|꽃|상품|디자인)|这(?:款|束|个|一款)|此款/iu.test(t);
}
export function productReference(text: string, pageProduct?: string) {
  const links = [...text.matchAll(/https:\/\/[^\s<>"']+/gi)].map(m => m[0].replace(/[.,;!?\])}，。]+$/u, ""));
  const exact = links.map(canonicalProductUrl).filter((x):x is PurchaseReference=>Boolean(x));
  const sku = text.replace(/https:\/\/[^\s]+/gi, "").toUpperCase().match(/\bSF-[A-Z0-9-]{2,40}\b/g)?.filter(id=>id!=="SF-DANANG"&&id!=="SF-DALAT");
  const uniqueSku = Array.from(new Set(sku || []));
  if (uniqueSku.length > 1 || new Set(exact.map(x => x.slug)).size > 1 || new Set(exact.map(x => x.city).filter(Boolean)).size>1 || new Set(exact.map(x=>x.size).filter(Boolean)).size>1) return { ambiguous:true as const };
  if (exact[0] || uniqueSku[0]) return { reference:{...exact[0],sku:uniqueSku[0]} as PurchaseReference };
  const images = Array.from(new Set(links.map(catalogImageKey).filter((x):x is string=>Boolean(x))));
  if (images.length>1) return { ambiguous:true as const };
  if (images[0]) return { reference:{image:images[0]} as PurchaseReference };
  if (pageProduct && isThisProduct(text)) {
    const reference=canonicalProductUrl(pageProduct);
    if(reference) return {reference};
  }
  return {};
}
export function cardReference(card: IvoryProductCard, useSize:boolean): PurchaseReference {
  const link=canonicalProductUrl(card.href);
  return {sku:card.sku,slug:card.slug,city:link?.city,size:useSize?link?.size:undefined};
}

export function parseRequestedSize(text:string):ProductSizeId|undefined {
  const t=foldIvoryText(text).normalize("NFC").replace(/https:\/\/[^\s]+/g,"").replace(/\bsf-[a-z0-9-]+\b/g,"").trim();
  if(/\b(?:larger|bigger|smaller|to hon|lon hon|nho hon|be hon)\b|крупнее|больше|меньше|더 큰|더 크게|더 작은|작게|更大|大一点|更小|小一点/iu.test(t))return undefined;
  if(/^(?:s|sm)$/i.test(t)||/\b(?:size s|small|nho)\b|маленьк|스몰|작은 크기|小号|小尺寸/iu.test(t))return "sm";
  if(/^(?:m|md)$/i.test(t)||/\b(?:size m|medium|vua|trung binh)\b|средн|미디엄|중간 크기|中号|中尺寸/iu.test(t))return "md";
  if(/^(?:l|lg)$/i.test(t)||/\b(?:size l|large|lon)\b|большой|большого|라지|큰 크기|大号|大尺寸/iu.test(t))return "lg";
  return undefined;
}
export function fulfilment(text:string):IvoryPurchase["method"] {
  const t=foldIvoryText(text).normalize("NFC");
  if(/\b(?:pickup|pick up|collect (?:it|at)|nhan tai|lay tai|den lay|tu den)\b|самовывоз|заберу|픽업|방문 수령|自提|自取/iu.test(t))return "pickup";
  if(/\b(?:delivery|deliver|ship|giao hang|giao hoa|giao|phi giao|ship)\b|достав|배송|배달|配送|送货|送到/iu.test(t))return "delivery";
  return undefined;
}
export function dateTime(text:string) {
  const t=foldIvoryText(text).normalize("NFC").replace(/https:\/\/[^\s]+/g,"").replace(/\bsf-[a-z0-9-]+\b/g,"");
  return {
    dateKnown:/\b(?:today|tomorrow|tonight|hom nay|mai|toi nay|thu (?:hai|ba|tu|nam|sau|bay)|chu nhat|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b(?:\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?|\d{4}-\d{2}-\d{2})\b|завтра|сегодня|내일|오늘|明天|今天|\d{1,2}月\d{1,2}日/iu.test(t),
    timeKnown:/\b(?:[01]?\d|2[0-3])[:h][0-5]\d\b|\b(?:[01]?\d|2[0-3])\s*(?:am|pm|gio|h)\b|\d{1,2}\s*(?:час|시|点)/iu.test(t),
  };
}
export function addonAnswer(text:string) {
  const t=foldIvoryText(text).normalize("NFC");
  return /^(?:yes|no|no thanks|ok|okay|sure|co|khong|vang|da|khong can|да|нет|네|아니요|좋아요|好|是|不用|不要)[.!?。]?$/iu.test(t)
    || /\b(?:card|note|add on|addon|extra|no extra|thiep|loi nhan|khong them|bo qua|skip|without|teddy|chocolate|gau bong)\b|открытк|дополн|без дополн|카드|추가|추가 없이|贺卡|附加|不要加/iu.test(t);
}
export function wantsNewDesign(text:string) {
  const t=foldIvoryText(text).normalize("NFC");
  return /\b(?:new order|another order|don moi|bat dau lai|start over|other designs?|other bouquets?|other options?|mau (?:nao )?khac|show me more)\b|другие варианты|новый заказ|다른 디자인|새 주문|其他款|别的款|新订单/iu.test(t);
}

type PurchaseCopy = {chosen:string; size:string; fuller:string; fixed:string; notSize:string; overBudget:string; aboveBudget:string; budgetTag:string; someOverBudget:string; addons:string; note:string; method:string; date:string; time:string; day:string; ready:string; timing:string; fee:string; pickup:string; missing:string; photo:string; identify:string; photoLabel:string; photoBusy:string; photoInfo:string; choose:string; chooseSize:string; open:string; photoMarker:string; receivedMarker:string};
export const purchaseCopy = {
  en:{chosen:"Lovely choice: {name} ({sku}) in {city}.",size:"Which of these available sizes suits you?",fuller:"For a fuller arrangement, the larger listed size is a lovely option; choose what feels right for you.",fixed:"This design is sold at one listed size and price.",notSize:"That size isn’t available within the listed offers. Please choose one below.",overBudget:"This exact design has no listed size within your budget; the actual prices are below. No obligation to spend more.",aboveBudget:"The chosen size is above your stated budget; you can still choose another size.",budgetTag:"Above budget",someOverBudget:"Some listed sizes exceed your budget; there is no need to spend more.",addons:"Would you like to add an extra? Available options: {extras}. You can also skip them.",note:"If you choose an extra that needs a message, write it on the product page.",method:"Would you prefer delivery or pickup?",date:"What day and time would you like to receive the flowers?",time:"What time would suit you?",day:"Which day would suit you?",ready:"Open your chosen design, add it to the cart and proceed to checkout. Select any extras and enter the recipient, address or pickup and date/time there. Nothing has been ordered yet.",timing:"The checkout checks preparation and delivery timing; our florist must confirm availability. Studio hours: 07:00–20:30.",fee:"Delivery cost is calculated from the address at checkout, not guaranteed here.",pickup:"Pickup details will be confirmed at checkout.",missing:"I can’t confirm this exact design in {city}. Please check the Sisters Flowers link or product code, or ask our florist. I won’t replace it without your consent.",photo:"I can’t reliably identify this design from the photo alone. Please paste its Sisters Flowers product link or SF code if you have it, or ask our florist to help identify it.",identify:"Which design do you mean? Please send one Sisters Flowers link or product code.",photoLabel:"Match photo",photoBusy:"Checking the photo…",photoInfo:"Compares locally with recently shown catalogue photos. Your file is not uploaded. For other photos, share the product link/code or contact the florist.",choose:"Choose this",chooseSize:"Choose size",open:"Open & order",photoMarker:"[Photo matching request]",receivedMarker:"[Photo received in Messenger]"},
  vi:{chosen:"Bạn chọn mẫu rất đẹp: {name} ({sku}) tại {city}.",size:"Bạn thích kích thước nào trong các lựa chọn đang có ạ?",fuller:"Nếu muốn hoa trông đầy đặn hơn, bạn có thể chọn cỡ lớn hơn trong danh sách; cứ chọn cỡ bạn thích nhé.",fixed:"Mẫu này có một kích thước và mức giá niêm yết.",notSize:"Kích thước đó chưa có trong các lựa chọn hiện tại. Bạn chọn một cỡ bên dưới nhé.",overBudget:"Mẫu này chưa có kích thước trong ngân sách của bạn; đây là giá thực tế. Bạn không cần tăng ngân sách.",aboveBudget:"Cỡ bạn chọn vượt ngân sách đã nói; bạn vẫn có thể chọn cỡ khác.",budgetTag:"Vượt ngân sách",someOverBudget:"Một số cỡ có giá vượt ngân sách; bạn không cần tăng ngân sách.",addons:"Bạn có muốn thêm quà nhỏ không ạ? Các lựa chọn đang có: {extras}. Bạn cũng có thể bỏ qua.",note:"Nếu chọn phụ kiện cần lời nhắn, hãy nhập nội dung trên trang sản phẩm.",method:"Bạn muốn giao tận nơi hay đến cửa hàng nhận hoa ạ?",date:"Bạn muốn nhận hoa ngày nào, lúc mấy giờ ạ?",time:"Bạn muốn nhận hoa lúc mấy giờ ạ?",day:"Bạn muốn nhận hoa ngày nào ạ?",ready:"Mở mẫu bạn đã chọn, thêm vào giỏ hàng rồi đặt hàng. Chọn phụ kiện, nhập người nhận, địa chỉ hoặc điểm nhận và ngày giờ tại đó. Đơn hàng chưa được tạo.",timing:"Hệ thống sẽ kiểm tra thời gian làm và giao hoa khi đặt hàng; nhân viên cần xác nhận khả năng phục vụ. Giờ mở cửa: 07:00–20:30.",fee:"Phí giao hàng được tính theo địa chỉ khi đặt hàng, chưa được xác nhận ở đây.",pickup:"Thông tin nhận tại cửa hàng sẽ được xác nhận khi đặt hàng.",missing:"Mình chưa xác nhận được đúng mẫu này tại {city}. Bạn kiểm tra lại liên kết hoặc mã SF, hoặc nhờ nhân viên hỗ trợ nhé. Mình sẽ không tự đổi sang mẫu khác.",photo:"Mình chưa thể xác định chính xác mẫu hoa chỉ từ ảnh. Bạn gửi liên kết sản phẩm Sisters Flowers hoặc mã SF nếu có, hoặc nhờ nhân viên nhận diện mẫu nhé.",identify:"Bạn chọn mẫu nào ạ? Vui lòng gửi một liên kết Sisters Flowers hoặc mã sản phẩm.",photoLabel:"So khớp ảnh",photoBusy:"Đang kiểm tra ảnh…",photoInfo:"So sánh trên thiết bị với ảnh sản phẩm vừa xem. Ảnh của bạn không được tải lên. Với ảnh khác, gửi liên kết/mã sản phẩm hoặc liên hệ nhân viên.",choose:"Chọn mẫu này",chooseSize:"Chọn cỡ",open:"Mở và đặt hoa",photoMarker:"[Yêu cầu so khớp ảnh]",receivedMarker:"[Ảnh nhận qua Messenger]"},
  ru:{chosen:"Прекрасный выбор: {name} ({sku}) в {city}.",size:"Какой из доступных размеров вам подходит?",fuller:"Если хочется более пышную композицию, можно выбрать больший размер из списка; решайте, как вам нравится.",fixed:"Этот вариант продаётся в одном указанном размере и по одной цене.",notSize:"Такого размера сейчас нет среди предложений. Выберите один из показанных.",overBudget:"У этого варианта нет размера в рамках вашего бюджета; ниже актуальные цены. Увеличивать бюджет не обязательно.",aboveBudget:"Выбранный размер дороже указанного бюджета; можно выбрать другой размер.",budgetTag:"Выше бюджета",someOverBudget:"Некоторые размеры дороже вашего бюджета. Увеличивать его не обязательно.",addons:"Хотите добавить небольшой подарок? Доступно: {extras}. Можно также отказаться.",note:"Если для дополнения нужно послание, напишите его на странице товара.",method:"Вам удобнее доставка или самовывоз?",date:"В какой день и в какое время вы хотите получить цветы?",time:"Какое время вам удобнее?",day:"В какой день вам удобно?",ready:"Откройте выбранный товар, добавьте его в корзину и оформите заказ. Там выберите дополнения, укажите получателя, адрес или самовывоз и дату/время. Заказ пока не создан.",timing:"При оформлении проверяется время изготовления и доставки; наличие должен подтвердить флорист. Часы работы: 07:00–20:30.",fee:"Стоимость доставки рассчитывается по адресу при оформлении, здесь она ещё не подтверждена.",pickup:"Детали самовывоза подтвердятся при оформлении.",missing:"Не могу подтвердить этот точный вариант в {city}. Проверьте ссылку или код SF либо обратитесь к флористу. Не буду заменять его без согласия.",photo:"Не могу надёжно определить точный товар по одному фото. Пришлите ссылку Sisters Flowers или код SF, если он есть, либо попросите флориста помочь.",identify:"Какой именно вариант? Пришлите одну ссылку Sisters Flowers или код товара.",photoLabel:"Сопоставить фото",photoBusy:"Проверяю фото…",photoInfo:"Локально сравним с недавно показанными фото каталога. Ваш файл не загружается. Для других фото пришлите ссылку/код или обратитесь к флористу.",choose:"Выбрать",chooseSize:"Выбрать размер",open:"Открыть и заказать",photoMarker:"[Запрос сопоставления фото]",receivedMarker:"[Фото из Messenger]"},
  ko:{chosen:"멋진 선택이에요! {city}의 {name} ({sku})입니다.",size:"판매 중인 크기 중 어떤 크기가 좋으세요?",fuller:"더 풍성한 느낌을 원하시면 목록의 더 큰 크기도 좋아요. 마음에 드는 크기를 선택하세요.",fixed:"이 상품은 한 가지 표시된 크기와 가격으로 판매돼요.",notSize:"그 크기는 현재 판매 목록에 없어요. 아래 옵션 중 선택하세요.",overBudget:"이 상품에는 예산에 맞는 크기가 없어요. 실제 가격은 아래에 있어요. 예산을 늘릴 필요는 없어요.",aboveBudget:"선택한 크기는 말씀하신 예산보다 비싸요. 다른 크기도 선택할 수 있어요.",budgetTag:"예산 초과",someOverBudget:"일부 크기는 예산을 초과해요. 예산을 늘릴 필요는 없어요.",addons:"작은 선물을 추가할까요? 현재 가능한 옵션: {extras}. 건너뛸 수도 있어요.",note:"메시지가 필요한 추가 상품은 상품 페이지에서 내용을 입력하세요.",method:"배송과 매장 픽업 중 어떤 것을 원하세요?",date:"언제 꽃을 받고 싶으세요? 날짜와 시간을 알려주세요.",time:"몇 시가 좋으세요?",day:"어느 날짜가 좋으세요?",ready:"선택한 상품을 열어 장바구니에 담고 주문 화면으로 이동하세요. 추가 상품, 받는 분, 주소 또는 픽업, 날짜와 시간은 그곳에서 입력하세요. 아직 주문되지 않았어요.",timing:"주문 시 제작 및 배송 시간이 확인되며 플로리스트가 가능 여부를 확인해야 해요. 영업시간: 07:00–20:30.",fee:"배송비는 주문 시 주소에 따라 계산되며 여기서는 확정되지 않아요.",pickup:"픽업 세부 정보는 주문 시 확인돼요.",missing:"{city}에서 이 상품을 확인할 수 없어요. 링크나 SF 상품 코드를 확인하시거나 플로리스트에게 문의하세요. 동의 없이 다른 상품으로 바꾸지는 않아요.",photo:"사진만으로 정확한 상품을 확인하기 어려워요. Sisters Flowers 상품 링크나 SF 코드를 보내시거나 플로리스트에게 문의해 주세요.",identify:"어떤 디자인인가요? Sisters Flowers 상품 링크 또는 코드를 하나 보내 주세요.",photoLabel:"사진 비교",photoBusy:"사진 확인 중…",photoInfo:"최근 표시한 상품 사진과 기기에서만 비교해요. 파일은 업로드되지 않아요. 다른 사진은 상품 링크/코드 또는 플로리스트에게 문의하세요.",choose:"이 디자인 선택",chooseSize:"크기 선택",open:"열고 주문하기",photoMarker:"[사진 비교 요청]",receivedMarker:"[Messenger 사진 수신]"},
  zh:{chosen:"很棒的选择！{city}的{name}（{sku}）。",size:"您喜欢哪一个现有尺寸呢？",fuller:"如果希望花束更饱满，可以考虑列表中的大一号；选择适合自己的就好。",fixed:"这款商品只有一个标示尺寸和价格。",notSize:"目前没有这个尺寸，请从下方的现有选项中选择。",overBudget:"这款商品没有符合您预算的尺寸，实际价格如下。不必提高预算。",aboveBudget:"您选择的尺寸超过之前的预算，仍可选择其他尺寸。",budgetTag:"超出预算",someOverBudget:"部分尺寸超出您的预算，不必提高预算。",addons:"想搭配小礼物吗？目前可选：{extras}。也可以跳过。",note:"如果选了需要留言的附加商品，请在商品页面填写内容。",method:"您希望送货上门还是到店自提？",date:"请问您想在哪一天、什么时间收到鲜花？",time:"您希望几点收到？",day:"您希望哪一天收到？",ready:"打开所选商品，加入购物车后结账。在那里选择附加商品、填写收件人、配送地址或自提以及日期时间。订单尚未创建。",timing:"结账时会检查制作及配送时间，花艺师需确认是否可安排。营业时间：07:00–20:30。",fee:"运费结账时按地址计算，此处尚未确认。",pickup:"自提详情将在结账时确认。",missing:"暂时无法确认{city}有这款商品。请检查 Sisters Flowers 链接或 SF 商品编码，也可以联系花艺师。我不会未经您同意更换款式。",photo:"仅凭照片暂时无法可靠确认是哪款商品。请发送 Sisters Flowers 商品链接或 SF 编码，或者请花艺师帮忙识别。",identify:"您指的是哪一款？请发送一个 Sisters Flowers 商品链接或编码。",photoLabel:"匹配照片",photoBusy:"正在检查照片…",photoInfo:"仅在您的设备上比较最近显示的商品照片，不上传文件。其他照片可发送商品链接/编码或联系花艺师。",choose:"选择此款",chooseSize:"选择尺寸",open:"打开并订购",photoMarker:"[照片匹配请求]",receivedMarker:"[收到 Messenger 照片]"},
} satisfies Record<Locale,PurchaseCopy>;

export function purchaseSelectPayload(card:IvoryProductCard) {
  const link=canonicalProductUrl(card.href);
  if(!link?.slug||!/^SF-[A-Z0-9-]{2,40}$/i.test(card.sku))return undefined;
  return "IVORY_SELECT_V1:"+card.sku.toUpperCase()+":"+(link.size||"fixed");
}
export function purchaseSelectPostbackText(payload:unknown) {
  if(typeof payload!=="string")return undefined;
  const match=/^IVORY_SELECT_V1:(SF-[A-Z0-9-]{2,40}):(sm|md|lg|fixed)$/.exec(payload);
  return match?match[1]+(match[2]==="fixed"?"":" "+match[2]):undefined;
}
