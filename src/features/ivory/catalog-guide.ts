import { catalogQueryToSearchParams, type CatalogQuery } from "@/lib/catalog-query";
import type { Locale } from "@/i18n/config";
export const GUIDE_STEPS = ["type","price","color","mood","occasion","flower","style"] as const;
export type GuideStep = typeof GUIDE_STEPS[number];
export type GuideView = GuideStep | "results";
export const GUIDE_CITY = "danang";
export const GUIDE_STORE = "SF-DANANG";
export const GUIDE_CHAT = "https://m.me/134018413136950";
export function guideView(value: unknown): GuideView {
  return value === "results" || GUIDE_STEPS.includes(value as GuideStep) ? value as GuideView : "type";
}
export function guideHref(locale: Locale, query: CatalogQuery = {}, view: GuideView = "type") {
  const params = catalogQueryToSearchParams(query);
  params.set("city",GUIDE_CITY);
  params.set("guideView",view);
  return "/"+locale+"/ivory-guide?"+params.toString();
}
export function guideProductHref(locale: Locale,slug:string) {
  return "/"+locale+"/shop/"+encodeURIComponent(slug)+"?store_code="+GUIDE_STORE;
}
export const guideCopy = {
  en:{find:"Find your flowers",welcome:"Hi, I’m Ivory. How can I help?",steps:"Step {n} of 7",questions:["What are you looking for?","What is your budget?","Which colours do you like?","Which colour mood suits you?","What is the occasion?","Which flowers do you like?","What style do you prefer?"],skip:"Skip",next:"Next",back:"Back",edit:"Edit filters",results:"Flowers picked for you",show:"Show matching flowers",choose:"Choose any you like, or skip.",single:"Choose one, or skip.",chat:"Back to Ivory chat",view:"View product",loading:"Updating…",failed:"Could not update the count",invalidPrice:"Enter a valid VND range (minimum ≤ maximum).",help:"Talk to a florist"},
  vi:{find:"Chọn hoa",welcome:"Mình là Ivory. Bạn cần gì hôm nay?",steps:"Bước {n}/7",questions:["Bạn đang tìm sản phẩm nào?","Ngân sách của bạn là bao nhiêu?","Bạn thích màu nào?","Bạn thích tông màu nào?","Bạn chọn hoa cho dịp nào?","Bạn thích loại hoa nào?","Bạn thích phong cách nào?"],skip:"Bỏ qua",next:"Tiếp theo",back:"Quay lại",edit:"Sửa bộ lọc",results:"Hoa dành riêng cho bạn",show:"Xem hoa phù hợp",choose:"Chọn các mục bạn thích hoặc bỏ qua.",single:"Chọn một mục hoặc bỏ qua.",chat:"Quay lại chat Ivory",view:"Xem sản phẩm",loading:"Đang cập nhật…",failed:"Không thể cập nhật số lượng",invalidPrice:"Nhập khoảng giá hợp lệ (từ ≤ đến).",help:"Gặp nhân viên"},
  ru:{find:"Подобрать цветы",welcome:"Я Ivory. Чем помочь?",steps:"Шаг {n} из 7",questions:["Что вы ищете?","Какой у вас бюджет?","Какие цвета вам нравятся?","Какую палитру предпочитаете?","Для какого события?","Какие цветы вам нравятся?","Какой стиль вам нравится?"],skip:"Пропустить",next:"Далее",back:"Назад",edit:"Изменить фильтры",results:"Цветы специально для вас",show:"Показать цветы",choose:"Выберите варианты или пропустите.",single:"Выберите один вариант или пропустите.",chat:"Вернуться в чат Ivory",view:"Смотреть товар",loading:"Обновление…",failed:"Не удалось обновить количество",invalidPrice:"Введите верный диапазон цен (от ≤ до).",help:"Связь с флористом"},
  ko:{find:"꽃 찾아보기",welcome:"Ivory입니다. 무엇을 도와드릴까요?",steps:"7단계 중 {n}단계",questions:["어떤 상품을 찾으세요?","예산은 얼마인가요?","어떤 색상을 좋아하세요?","어떤 색감이 좋으세요?","어떤 행사를 위한 꽃인가요?","어떤 꽃을 좋아하세요?","어떤 스타일을 좋아하세요?"],skip:"건너뛰기",next:"다음",back:"이전",edit:"필터 수정",results:"당신을 위한 꽃",show:"꽃 보기",choose:"원하는 항목을 선택하거나 건너뛰세요.",single:"한 항목을 선택하거나 건너뛰세요.",chat:"Ivory 채팅으로",view:"상품 보기",loading:"업데이트 중…",failed:"상품 수를 업데이트할 수 없습니다",invalidPrice:"올바른 가격 범위를 입력하세요.",help:"직원 연결"},
  zh:{find:"挑选鲜花",welcome:"我是 Ivory，有什么可以帮您？",steps:"第 {n}/7 步",questions:["您在寻找哪种商品？","您的预算是多少？","您喜欢哪些颜色？","您喜欢哪种色调？","适合什么场合？","您喜欢哪些花？","您喜欢哪种风格？"],skip:"跳过",next:"下一步",back:"返回",edit:"修改筛选",results:"为您挑选的鲜花",show:"查看符合条件的鲜花",choose:"选择喜欢的选项，或跳过。",single:"选择一项，或跳过。",chat:"返回 Ivory 聊天",view:"查看商品",loading:"正在更新…",failed:"无法更新商品数量",invalidPrice:"请输入有效的价格区间（最低价 ≤ 最高价）。",help:"联系花艺师"},
} satisfies Record<Locale,{find:string;welcome:string;steps:string;questions:string[];skip:string;next:string;back:string;edit:string;results:string;show:string;choose:string;single:string;chat:string;view:string;loading:string;failed:string;invalidPrice:string;help:string}>;
