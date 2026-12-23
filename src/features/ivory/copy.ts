import type { Locale } from "@/i18n/config";

export type IvoryCopy = {
  greeting: string;
  delivery: string;
  catalogIntro: string;
  catalogEmpty: string;
  catalogNoExact: string;
  catalogAlternatives: string;
  viewProduct: string;
  viewAll: string;
  handoff: string;
  askCity: string;
  waiting: string;
  unknown: string;
  cityDaNang: string;
  cityDaLat: string;
  freeWithin: string;
};

export const ivoryCopy: Record<Locale, IvoryCopy> = {
  vi: {
    greeting:
      "Xin chào, mình là Ivory của Sisters Flowers. Bạn muốn chọn hoa, hỏi phí giao, hay nhắn studio?",
    delivery:
      "Phí giao {city} được tính từ studio tới địa chỉ. Trong {km} km là {base}. Từ {freeFrom}, giao trong {km} km được miễn phí. Ngoài {km} km, phí là {base} cộng {extra} cho mỗi km thêm, kể cả đơn từ {freeFrom}. Mình không bịa giá. Gửi địa chỉ nếu bạn muốn studio xác nhận phí.",
    catalogIntro: "Đây là hoa thật tại {city}, giá lấy từ cửa hàng:",
    catalogEmpty:
      "Mình chưa thấy mẫu phù hợp trong ngân sách này tại {city}. Bạn thử mức khác, hoặc nhắn studio.",
    catalogNoExact:
      "Không có mẫu khớp đúng yêu cầu tại {city}.",
    catalogAlternatives: "Một vài mẫu gần với yêu cầu, không phải kết quả khớp chính xác:",
    viewProduct: "Xem sản phẩm",
    viewAll: "Xem tất cả hoa",
    handoff:
      "Mình chuyển cuộc trò chuyện cho studio {city}. Nhân viên sẽ trả lời tại đây.",
    askCity:
      "Bạn muốn nhắn studio Đà Nẵng hay Đà Lạt? Hãy chọn một studio.",
    waiting: "Studio đã nhận tin. Ivory tạm dừng trả lời tự động cho đến khi nhân viên xong.",
    unknown:
      "Mình có thể gợi ý hoa theo ngân sách, nói phí giao hiện tại, hoặc chuyển bạn cho studio. Bạn cần gì?",
    cityDaNang: "Đà Nẵng",
    cityDaLat: "Đà Lạt",
    freeWithin: "miễn phí",
  },
  en: {
    greeting:
      "Hello, I'm Ivory from Sisters Flowers. Would you like bouquet ideas, the delivery fee, or a person from the studio?",
    delivery:
      "Delivery in {city} is priced from the studio to the confirmed address. Within {km} km the fee is {base}. From {freeFrom}, delivery within {km} km is free. Beyond {km} km the fee is {base} plus {extra} for each extra km, including orders from {freeFrom}. I only use the live studio rules. Send an address if you want the studio to confirm the fee.",
    catalogIntro: "These are real {city} bouquets, with shop prices:",
    catalogEmpty:
      "I could not find a matching bouquet in that budget for {city}. Try another amount, or ask the studio.",
    catalogNoExact: "There is no exact match for that request in {city}.",
    catalogAlternatives: "These are nearby alternatives, not exact matches:",
    viewProduct: "View product",
    viewAll: "View all flowers",
    handoff: "I'm passing this chat to the {city} studio. A person will reply here.",
    askCity: "Which studio should take this chat, Da Nang or Da Lat?",
    waiting:
      "The studio has this chat. Ivory will pause automatic replies until staff finish.",
    unknown:
      "I can suggest bouquets by budget, explain the current delivery fee, or pass you to the studio. What do you need?",
    cityDaNang: "Da Nang",
    cityDaLat: "Da Lat",
    freeWithin: "free",
  },
  ru: {
    greeting:
      "Здравствуйте, я Ivory из Sisters Flowers. Подобрать букет, назвать стоимость доставки или позвать сотрудника студии?",
    delivery:
      "Доставка в {city} считается от студии до подтверждённого адреса. В пределах {km} км — {base}. От {freeFrom} доставка в пределах {km} км бесплатна. Дальше {km} км: {base} плюс {extra} за каждый дополнительный км, в том числе для заказов от {freeFrom}. Я называю только действующие правила студии. Пришлите адрес, если нужна точная сумма.",
    catalogIntro: "Это настоящие букеты {city} с ценами магазина:",
    catalogEmpty:
      "В этом бюджете для {city} подходящего букета нет. Попробуйте другую сумму или напишите студии.",
    catalogNoExact: "В {city} нет точного совпадения с этим запросом.",
    catalogAlternatives: "Это близкие варианты, а не точные совпадения:",
    viewProduct: "Смотреть товар",
    viewAll: "Все цветы",
    handoff: "Передаю чат студии {city}. Сотрудник ответит здесь.",
    askCity: "Какой студии передать чат: Дананг или Далат?",
    waiting:
      "Студия уже видит этот чат. Ivory не отвечает автоматически, пока сотрудник не закончит.",
    unknown:
      "Я могу предложить букеты по бюджету, объяснить текущую доставку или передать вас студии. Что нужно?",
    cityDaNang: "Дананг",
    cityDaLat: "Далат",
    freeWithin: "бесплатно",
  },
  ko: {
    greeting:
      "안녕하세요, Sisters Flowers의 Ivory입니다. 꽃다발 추천, 배송비, 아니면 스튜디오 직원 연결 중 무엇이 필요하신가요?",
    delivery:
      "{city} 배송비는 스튜디오에서 확인된 주소까지의 거리로 계산합니다. {km}km 이내는 {base}입니다. {freeFrom} 이상이면 {km}km 이내 배송이 무료입니다. {km}km를 넘으면 {base}에 추가 1km마다 {extra}이 더해지며, {freeFrom} 이상 주문도 같습니다. 실제 스튜디오 기준만 안내합니다. 정확한 금액이 필요하면 주소를 보내 주세요.",
    catalogIntro: "실제 {city} 꽃다발과 샵 가격입니다:",
    catalogEmpty:
      "{city}에서 그 예산에 맞는 꽃다발을 찾지 못했습니다. 다른 금액을 알려 주시거나 스튜디오에 문의해 주세요.",
    catalogNoExact: "{city}에서 그 요청과 정확히 맞는 상품이 없습니다.",
    catalogAlternatives: "정확한 결과가 아니라 가까운 대안입니다:",
    viewProduct: "상품 보기",
    viewAll: "모든 꽃 보기",
    handoff: "대화를 {city} 스튜디오에 넘깁니다. 직원이 여기서 답합니다.",
    askCity: "어느 스튜디오에 연결할까요? 다낭 또는 달랏을 선택해 주세요.",
    waiting:
      "스튜디오가 이 대화를 받았습니다. 직원이 마칠 때까지 Ivory는 자동 답변을 멈춥니다.",
    unknown:
      "예산에 맞는 꽃다발, 현재 배송비, 또는 스튜디오 연결을 도와드릴 수 있습니다. 무엇이 필요하신가요?",
    cityDaNang: "다낭",
    cityDaLat: "달랏",
    freeWithin: "무료",
  },
  zh: {
    greeting:
      "你好，我是 Sisters Flowers 的 Ivory。你想看花束建议、了解运费，还是请店员回复？",
    delivery:
      "{city} 的运费按工作室到已确认地址的距离计算。{km} 公里内是 {base}。订单满 {freeFrom} 且在 {km} 公里内可免运费。超过 {km} 公里时，费用为 {base} 另加每公里 {extra}，满 {freeFrom} 的订单也一样。我只使用工作室当前规则。如需确认费用，请发送地址。",
    catalogIntro: "这些是 {city} 的真实花束和商店价格：",
    catalogEmpty:
      "在 {city} 这个预算里暂时没有合适的花束。可以换一个金额，或请店员帮忙。",
    catalogNoExact: "在 {city} 没有完全符合该要求的商品。",
    catalogAlternatives: "这些是相近备选，不是精确匹配：",
    viewProduct: "查看商品",
    viewAll: "查看全部鲜花",
    handoff: "我把对话转给{city}工作室，店员会在这里回复。",
    askCity: "要把对话转给哪一家工作室？请选择岘港或大叻。",
    waiting: "工作室已收到。店员处理完之前，Ivory 会暂停自动回复。",
    unknown:
      "我可以按预算推荐花束、说明当前运费，或转给工作室。你需要哪一项？",
    cityDaNang: "岘港",
    cityDaLat: "大叻",
    freeWithin: "免费",
  },
};

export function ivoryCityName(locale: Locale, city: "danang" | "dalat") {
  const copy = ivoryCopy[locale];
  return city === "dalat" ? copy.cityDaLat : copy.cityDaNang;
}

export function ivoryHandoffMessage(locale: Locale, city: "danang" | "dalat") {
  return ivoryCopy[locale].handoff.replace("{city}", ivoryCityName(locale, city));
}
