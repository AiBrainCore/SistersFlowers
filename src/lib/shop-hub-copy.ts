import type { Dictionary } from "@/i18n/dictionaries";
import type { Locale } from "@/i18n/config";
import type { ShopHub, DanangSalesSlug } from "@/lib/shop-hubs";

export function shopHubCopy(dictionary: Dictionary, hub: ShopHub | null, locale: Locale = "vi") {
  if (!hub) {
    return {
      title: dictionary.shop.title,
      seoTitle: dictionary.shop.seoTitle,
      seoDescription: dictionary.shop.seoDescription,
      path: "/shop",
    };
  }
  if (hub.kind === "local") {
    const [title, seoDescription] = LOCAL_COPY[locale][hub.slug];
    return { title, seoTitle: title, seoDescription, path: hub.path };
  }
  if (hub.kind === "city") {
    return hub.city === "dalat"
      ? {
          title: dictionary.shop.titleDalat,
          seoTitle: dictionary.shop.seoTitleDalat,
          seoDescription: dictionary.shop.seoDescriptionDalat,
          path: hub.path,
        }
      : {
          title: dictionary.shop.titleDanang,
          seoTitle: dictionary.shop.seoTitleDanang,
          seoDescription: dictionary.shop.seoDescriptionDanang,
          path: hub.path,
        };
  }
  const pack =
    dictionary.shop.hubs[hub.slug as keyof typeof dictionary.shop.hubs];
  return {
    title: pack.title,
    seoTitle: pack.seoTitle,
    seoDescription: pack.seoDescription,
    path: hub.path,
  };
}

/** Category-specific local buying advice, not interchangeable city-name boilerplate. */
const LOCAL_COPY: Record<Locale, Record<DanangSalesSlug, readonly [string, string]>> = {
  vi: {
    bouquet: ["Bó hoa tươi Đà Nẵng", "Chọn bó hoa tươi theo màu sắc, loại hoa và ngân sách tại Sisters Flowers Đà Nẵng. Xem giá, kích thước và chọn giao hoa hoặc nhận tại shop."],
    "flower-basket": ["Giỏ hoa tươi Đà Nẵng", "Khám phá giỏ hoa tặng sinh nhật, thăm hỏi hoặc chúc mừng tại Đà Nẵng. So sánh mẫu và kích thước, xem giá trước khi đặt."],
    "stand-congrats": ["Kệ hoa khai trương, chúc mừng Đà Nẵng", "Chọn kệ hoa chúc mừng khai trương, sự kiện hoặc lễ kỷ niệm tại Đà Nẵng. Xem kích thước và giá; liên hệ shop nếu cần nội dung băng rôn riêng."],
    "stand-funeral": ["Kệ hoa chia buồn, hoa viếng Đà Nẵng", "Chọn kệ hoa viếng và hoa chia buồn trang nhã tại Đà Nẵng. Xem mẫu, giá và liên hệ shop để trao đổi thời gian, địa điểm viếng."],
    birthday: ["Hoa sinh nhật Đà Nẵng", "Tìm hoa sinh nhật phù hợp với người nhận tại Đà Nẵng. Lọc theo ngân sách, màu sắc hoặc loại hoa, xem giá và chọn thời gian giao."],
    rose: ["Hoa hồng tươi Đà Nẵng", "Khám phá các mẫu hoa có hoa hồng tại Đà Nẵng, từ bó hoa đến giỏ hoa. Chọn màu sắc, mức giá và kích thước phù hợp."],
  },
  en: {
    bouquet: ["Fresh flower bouquets in Da Nang", "Choose a fresh bouquet by colour, flower type or budget at Sisters Flowers Da Nang. Compare sizes and prices, then choose delivery or shop pickup."],
    "flower-basket": ["Flower baskets in Da Nang", "Browse flower baskets for birthdays, visits and congratulations in Da Nang. Compare arrangements, sizes and prices before ordering."],
    "stand-congrats": ["Grand opening and congratulatory flowers in Da Nang", "Find congratulatory flower stands for openings, events and celebrations in Da Nang. Compare sizes and prices; ask the shop about custom ribbon messages."],
    "stand-funeral": ["Condolence and funeral flowers in Da Nang", "Browse respectful sympathy flower stands in Da Nang. Compare designs and prices, and contact the shop about the ceremony location and delivery time."],
    birthday: ["Birthday flowers in Da Nang", "Find birthday flowers to suit the recipient in Da Nang. Filter by budget, colour or flower type, compare prices and choose a delivery time."],
    rose: ["Fresh roses in Da Nang", "Discover arrangements featuring roses in Da Nang, from bouquets to baskets. Filter by colour and budget and compare available sizes."],
  },
  ru: {
    bouquet: ["Букеты свежих цветов в Дананге", "Выберите букет по цвету, виду цветов и бюджету в Sisters Flowers в Дананге. Сравните цены и размеры, оформите доставку или самовывоз."],
    "flower-basket": ["Цветочные корзины в Дананге", "Корзины цветов для дня рождения, визита или поздравления в Дананге. Сравните композиции, размеры и цены перед заказом."],
    "stand-congrats": ["Цветочные стойки для открытия и поздравления в Дананге", "Выберите цветочную стойку для открытия, торжества или мероприятия в Дананге. Сравните размеры и цены; уточните текст ленты у флориста."],
    "stand-funeral": ["Траурные цветы и стойки в Дананге", "Деликатные композиции для выражения соболезнований в Дананге. Посмотрите варианты и цены, согласуйте с магазином место и время доставки."],
    birthday: ["Цветы на день рождения в Дананге", "Подберите цветы на день рождения в Дананге по вкусу получателя. Фильтруйте по бюджету, цвету и виду цветов, выберите время доставки."],
    rose: ["Свежие розы в Дананге", "Композиции с розами в Дананге: букеты и корзины. Выберите оттенок и бюджет, сравните доступные размеры и цены."],
  },
  ko: {
    bouquet: ["다낭 생화 꽃다발", "시스터스 플라워 다낭에서 색상, 꽃 종류, 예산에 맞는 생화 꽃다발을 찾아보세요. 크기와 가격을 비교하고 배달 또는 매장 수령을 선택하세요."],
    "flower-basket": ["다낭 꽃바구니", "다낭에서 생일, 방문, 축하에 어울리는 꽃바구니를 찾아보세요. 주문 전에 디자인과 크기, 가격을 비교할 수 있습니다."],
    "stand-congrats": ["다낭 개업·축하 화환", "다낭의 개업식, 행사, 기념일에 어울리는 축하 화환을 선택하세요. 크기와 가격을 확인하고 리본 문구는 매장에 문의하세요."],
    "stand-funeral": ["다낭 근조 화환 및 조문 꽃", "다낭에서 정중한 추모와 조문을 위한 근조 화환을 찾아보세요. 디자인과 가격을 확인하고 장소와 배송 시간을 매장에 문의하세요."],
    birthday: ["다낭 생일 꽃 선물", "받는 분의 취향에 맞는 다낭 생일 꽃을 찾아보세요. 예산, 색상, 꽃 종류별로 검색하고 가격과 배달 시간을 선택하세요."],
    rose: ["다낭 생화 장미", "장미가 들어간 다낭 꽃다발과 꽃바구니를 찾아보세요. 색상과 예산에 맞춰 검색하고 크기와 가격을 비교하세요."],
  },
  zh: {
    bouquet: ["岘港鲜花花束", "在 Sisters Flowers 岘港花店按颜色、花材和预算挑选鲜花花束。比较尺寸和价格，选择配送或到店自取。"],
    "flower-basket": ["岘港鲜花花篮", "挑选适合生日、探望和祝贺的岘港鲜花花篮。下单前比较款式、尺寸和价格。"],
    "stand-congrats": ["岘港开业及祝贺花架", "挑选适合岘港开业、活动和庆典的祝贺花架。比较尺寸和价格，如需定制缎带祝福语请联系花店。"],
    "stand-funeral": ["岘港吊唁及慰问鲜花", "浏览适合岘港吊唁和慰问的雅致花架。查看款式与价格，并与花店确认仪式地点及配送时间。"],
    birthday: ["岘港生日鲜花", "为收花人挑选合适的岘港生日鲜花。按预算、颜色和花材筛选，查看价格并选择配送时间。"],
    rose: ["岘港新鲜玫瑰花", "探索岘港含玫瑰花的花束和花篮。按颜色和预算筛选，比较可选尺寸与价格。"],
  },
};
