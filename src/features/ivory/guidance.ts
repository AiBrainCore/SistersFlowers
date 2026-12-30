import type { Locale } from "@/i18n/config";
import { foldIvoryText } from "./intent";
import type { IvoryGuidancePayload, IvoryQuickReply } from "./types";

type Menu = "home" | "occasion" | "budget" | "flower";
type MenuCopy = Record<Menu, { prompt: string; choices: readonly string[] }>;

// Short labels work in the storefront and in Messenger's 20-character quick replies.
const copy: Record<Locale, MenuCopy> = {
  vi: {
    home: { prompt: "Mình là Ivory. Bạn muốn tìm hoa theo cách nào?", choices: ["Theo dịp", "Theo ngân sách", "Theo loại hoa", "Phí giao hàng", "Gặp nhân viên"] },
    occasion: { prompt: "Bạn chọn hoa cho dịp nào?", choices: ["Sinh nhật", "Kỷ niệm", "Chúc mừng", "Chia buồn", "Cưới"] },
    budget: { prompt: "Ngân sách tối đa của bạn là bao nhiêu? Bạn cũng có thể nhập số khác.", choices: ["300k", "500k", "1 triệu"] },
    flower: { prompt: "Bạn thích loại hoa nào?", choices: ["Hoa hồng", "Hoa lily", "Hoa tulip", "Hoa lan", "Hoa hướng dương"] },
  },
  en: {
    home: { prompt: "I'm Ivory. How would you like to find your flowers?", choices: ["By occasion", "By budget", "By flower type", "Delivery fee", "Talk to staff"] },
    occasion: { prompt: "What is the occasion?", choices: ["Birthday", "Anniversary", "Congratulations", "Condolence", "Wedding"] },
    budget: { prompt: "What is your maximum budget in VND? You can enter another amount too.", choices: ["300k", "500k", "1,000,000 VND"] },
    flower: { prompt: "Which flower do you like?", choices: ["Roses", "Lilies", "Tulips", "Orchids", "Sunflowers"] },
  },
  ru: {
    home: { prompt: "Я Ivory. Как вам удобнее выбрать цветы?", choices: ["По поводу", "По бюджету", "По виду цветов", "Цена доставки", "Связь с сотрудником"] },
    occasion: { prompt: "Для какого события нужны цветы?", choices: ["День рождения", "Годовщина", "Поздравление", "Соболезнование", "Свадьба"] },
    budget: { prompt: "Какой максимальный бюджет в донгах? Можно ввести другую сумму.", choices: ["300k", "500k", "1 000 000 VND"] },
    flower: { prompt: "Какие цветы вам нравятся?", choices: ["Розы", "Лилии", "Тюльпаны", "Орхидеи", "Подсолнухи"] },
  },
  ko: {
    home: { prompt: "안녕하세요, Ivory입니다. 어떤 기준으로 꽃을 찾을까요?", choices: ["행사별", "예산별", "꽃 종류별", "배송비", "직원 연결"] },
    occasion: { prompt: "어떤 행사를 위한 꽃인가요?", choices: ["생일", "기념일", "축하", "조의", "결혼"] },
    budget: { prompt: "최대 예산은 얼마인가요? 다른 금액도 입력할 수 있어요.", choices: ["300k", "500k", "1,000,000 VND"] },
    flower: { prompt: "어떤 꽃을 좋아하세요?", choices: ["장미", "백합", "튤립", "난초", "해바라기"] },
  },
  zh: {
    home: { prompt: "我是 Ivory。你想如何挑选鲜花？", choices: ["按场合", "按预算", "按花种", "配送费用", "联系店员"] },
    occasion: { prompt: "鲜花是用于什么场合？", choices: ["生日", "周年纪念", "祝贺", "慰问", "婚礼"] },
    budget: { prompt: "你的最高预算是多少越南盾？也可以输入其他金额。", choices: ["300k", "500k", "1,000,000 VND"] },
    flower: { prompt: "你喜欢哪种花？", choices: ["玫瑰", "百合", "郁金香", "兰花", "向日葵"] },
  },
};

const searchChoices: Record<"occasion" | "budget" | "flower", readonly string[]> = {
  occasion: ["birthday", "anniversary", "congratulations", "condolence", "wedding"],
  budget: ["300k", "500k", "1000000 VND"],
  flower: ["rose", "lily", "tulip", "orchid", "sunflower"],
};

export function ivoryGuide(locale: Locale, menu: Menu = "home"): IvoryGuidancePayload {
  const entry = copy[locale][menu];
  return { kind: "guide", prompt: entry.prompt, options: entry.choices.map(title => ({ title })) };
}

/** The selected text is always interpreted against our own localized vocabulary, not a client-provided command. */
export function interpretIvoryGuide(text: string, locale: Locale): {
  menu?: Menu; canonical?: string; locale?: Locale;
} {
  const folded = foldIvoryText(text);
  const order = [locale, ...Object.keys(copy).filter(item => item !== locale)] as Locale[];
  for (const lang of order) {
    const homeIndex = copy[lang].home.choices.findIndex(label => foldIvoryText(label) === folded);
    if (homeIndex >= 0) {
      if (homeIndex < 3) return { menu: (["occasion", "budget", "flower"] as const)[homeIndex], locale: lang };
      return { canonical: homeIndex === 3 ? "delivery fee" : "talk to staff", locale: lang };
    }
    for (const menu of ["occasion", "budget", "flower"] as const) {
      const i = copy[lang][menu].choices.findIndex(label => foldIvoryText(label) === folded);
      if (i >= 0) return { canonical: searchChoices[menu][i], locale: menu === "budget" ? undefined : lang };
    }
  }
  return {};
}
export function guideQuickReplies(payload: unknown): IvoryQuickReply[] | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const guide = payload as IvoryGuidancePayload;
  return guide.kind === "guide" ? guide.options : undefined;
}

export function otherCityNotice(locale: Locale) {
  return ({
    vi: "Trang Messenger này phục vụ cửa hàng Đà Nẵng. Mình không chuyển yêu cầu sang Đà Lạt. Bạn có cần hỗ trợ tại Đà Nẵng không?",
    en: "This Messenger page serves Da Nang. I cannot route your request to Da Lat. How can I help you in Da Nang?",
    ru: "Эта страница Messenger обслуживает только Дананг. Я не передаю запросы в Далат. Чем помочь в Дананге?",
    ko: "이 Messenger 페이지는 다낭 매장 전용입니다. 달랏으로 요청을 전달하지 않습니다. 다낭에서 무엇을 도와드릴까요?",
    zh: "此 Messenger 页面仅服务岘港门店，无法转接到大叻。需要岘港门店的帮助吗？",
  } satisfies Record<Locale, string>)[locale];
}

export function catalogUnavailable(locale: Locale) {
  return ({
    vi: "Mình chưa thể tải danh sách hoa. Bạn có thể xem các mẫu và giá hiện tại tại đây:",
    en: "I couldn't load the flowers right now. You can see current designs and prices here:",
    ru: "Сейчас не удалось загрузить цветы. Актуальные варианты и цены можно посмотреть здесь:",
    ko: "지금 꽃 목록을 불러오지 못했어요. 현재 상품과 가격은 여기에서 확인할 수 있습니다:",
    zh: "暂时无法加载鲜花列表。你可以在这里查看当前款式和价格：",
  } satisfies Record<Locale, string>)[locale];
}
