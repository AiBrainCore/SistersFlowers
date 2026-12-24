import type { Locale } from "@/i18n/config";

/**
 * Default staff locale (legacy). Prefer `mailStaffLocaleForCustomer`.
 * Studio inbox: Vietnamese when the guest used `vi`, else English.
 */
export const MAIL_STAFF_LOCALE: Locale = "vi";

/** Map storefront order/inquiry locale → studio inbox language. */
export function mailStaffLocaleForCustomer(
  customerLocale: string | null | undefined,
): Locale {
  return customerLocale === "vi" ? "vi" : "en";
}

type OrderCustomerCopy = {
  subject: (ref: string) => string;
  preheader: (ref: string) => string;
  heading: string;
  /** name, optional branch/city label for body copy */
  intro: (name: string, branch?: string | null) => string;
  statusNote: string;
  branchLabel: string;
  sellerLabel: string;
  statusLabel: string;
  itemsLabel: string;
  totalLabel: string;
  deliveryLabel: string;
  freeDeliveryNote: string;
  addressLabel: string;
  phoneLabel: string;
  dateLabel: string;
  notesLabel: string;
  cta: string;
  payCta: string;
  shopCta: string;
  accountCta: string;
  footer: string;
};

type OrderStudioCopy = {
  subject: (ref: string, name: string) => string;
  preheader: (ref: string) => string;
  heading: (branch?: string | null) => string;
  intro: (branch?: string | null) => string;
  openAdmin: string;
  branchLabel: string;
  referenceLabel: string;
  localeLabel: string;
  fulfillmentLabel: string;
  paymentMethodLabel: string;
  buyerLabel: string;
  receiverLabel: string;
  receiverSameAsBuyer: string;
  anonymousToRecipient: string;
  addressLabel: string;
  zoneLabel: string;
  deliveryWhenLabel: string;
  hotelRoomLabel: string;
  handwrittenCardLabel: string;
  handwrittenCardBanner: string;
  handwrittenCardWrite: string;
  handwrittenCardNone: string;
  notesLabel: string;
  totalLabel: string;
  studioDeskLabel: string;
  itemsLabel: string;
};

type AuthCopy = {
  welcomeSubject: string;
  welcomeHeading: string;
  welcomeIntro: (name?: string) => string;
  welcomeBody: string;
  verifySubject: string;
  verifyHeading: string;
  verifyIntro: string;
  verifyCta: string;
  verifyHint: string;
  accountCta: string;
};

type StatusPack = {
  subject: (ref: string) => string;
  heading: string;
  intro: (name: string, branch?: string | null) => string;
  support: string;
};

type InquiryCopy = {
  ackSubject: string;
  ackHeading: string;
  ackIntro: (name: string, branch?: string | null) => string;
  ackBody: string;
  shopCta: string;
  studioSubject: (variant: string, name: string) => string;
  studioHeading: (branch?: string | null) => string;
  studioIntro: (branch?: string | null) => string;
  studioOpen: string;
  studioTypeLabel: string;
  studioNameLabel: string;
  studioEmailLabel: string;
  studioPhoneLabel: string;
  studioDateLabel: string;
  studioHotelLabel: string;
  studioVenueLabel: string;
  studioMessageLabel: string;
  studioBranchLabel: string;
};

type StudioPaymentCopy = {
  subject: (ref: string) => string;
  depositSubject: (ref: string) => string;
  preheader: (ref: string) => string;
  depositPreheader: (ref: string) => string;
  heading: string;
  depositHeading: string;
  nextPickup: string;
  nextDelivery: string;
  branchLabel: string;
  referenceLabel: string;
  customerLabel: string;
  phoneLabel: string;
  amountLabel: string;
  remainLabel: string;
  totalLabel: string;
  fulfillmentLabel: string;
  statusLabel: string;
  openOrder: string;
};

const orderCustomer: Record<Locale, OrderCustomerCopy> = {
  vi: {
    subject: (ref) => `Sisters Flowers — đã nhận đơn ${ref}`,
    preheader: (ref) => `Cảm ơn bạn. Mã đơn ${ref}.`,
    heading: "Đã nhận đơn của bạn",
    intro: (name, branch) =>
      branch
        ? `Xin chào ${name || "bạn"}, cảm ơn bạn đã đặt hoa tại Sisters Flowers — chi nhánh ${branch}.`
        : `Xin chào ${name || "bạn"}, cảm ơn bạn đã đặt hoa tại Sisters Flowers.`,
    statusNote:
      "Thanh toán đủ bằng VietQR trên trang thanh toán. Khi studio thấy tiền vào tài khoản, họ xác nhận và bắt đầu làm hoa — đơn online không nhận trả trước một phần. Nếu cần gấp — nhắn Zalo hoặc WhatsApp.",
    branchLabel: "Chi nhánh",
    sellerLabel: "Người bán",
    statusLabel: "Trạng thái",
    itemsLabel: "Sản phẩm",
    totalLabel: "Tạm tính",
    deliveryLabel: "Giao hàng",
    freeDeliveryNote:
      "Giao miễn phí trong 5 km vì tiền hoa từ 1.000.000 ₫.",
    addressLabel: "Địa chỉ",
    phoneLabel: "Điện thoại",
    dateLabel: "Ngày / giờ giao",
    notesLabel: "Ghi chú",
    cta: "Xem đơn hàng",
    payCta: "Thanh toán VietQR",
    shopCta: "Xem cửa hàng",
    accountCta: "Vào tài khoản",
    footer: "Đà Nẵng & Đà Lạt · sistersflowers.vn",
  },
  en: {
    subject: (ref) => `Sisters Flowers — order received ${ref}`,
    preheader: (ref) => `Thank you. Reference ${ref}.`,
    heading: "We received your order",
    intro: (name, branch) =>
      branch
        ? `Hi ${name || "there"}, thank you for ordering with Sisters Flowers — ${branch} branch.`
        : `Hi ${name || "there"}, thank you for ordering with Sisters Flowers.`,
    statusNote:
      "Pay the full amount with the VietQR on your pay page. When the studio sees the transfer in their bank, they confirm and start your bouquet — no deposit / partial pay for online shop orders. For anything urgent, message Zalo or WhatsApp.",
    branchLabel: "Branch",
    sellerLabel: "Seller",
    statusLabel: "Status",
    itemsLabel: "Items",
    totalLabel: "Subtotal",
    deliveryLabel: "Delivery",
    freeDeliveryNote:
      "Free delivery within 5 km because the flowers are from 1,000,000 VND.",
    addressLabel: "Address",
    phoneLabel: "Phone",
    dateLabel: "Delivery date / time",
    notesLabel: "Notes",
    cta: "View your order",
    payCta: "Pay with VietQR",
    shopCta: "Browse shop",
    accountCta: "Open account",
    footer: "Da Nang & Da Lat · sistersflowers.vn",
  },
  ru: {
    subject: (ref) => `Sisters Flowers — заказ получен ${ref}`,
    preheader: (ref) => `Спасибо. Номер заказа ${ref}.`,
    heading: "Мы получили ваш заказ",
    intro: (name, branch) =>
      branch
        ? `Здравствуйте${name ? `, ${name}` : ""}, спасибо за заказ в Sisters Flowers — филиал ${branch}.`
        : `Здравствуйте${name ? `, ${name}` : ""}, спасибо за заказ в Sisters Flowers.`,
    statusNote:
      "Оплатите полную сумму через VietQR на странице оплаты. Когда студия увидит перевод, она подтвердит заказ и начнёт собирать букет — для онлайн-заказов частичная предоплата не принимается. Срочно — напишите в Zalo или WhatsApp.",
    branchLabel: "Филиал",
    sellerLabel: "Продавец",
    statusLabel: "Статус",
    itemsLabel: "Товары",
    totalLabel: "Итого",
    deliveryLabel: "Доставка",
    freeDeliveryNote:
      "Бесплатная доставка в пределах 5 км, потому что цветы стоят от 1 000 000 донгов.",
    addressLabel: "Адрес",
    phoneLabel: "Телефон",
    dateLabel: "Дата / время доставки",
    notesLabel: "Заметки",
    cta: "Смотреть заказ",
    payCta: "Оплатить через VietQR",
    shopCta: "В магазин",
    accountCta: "Открыть аккаунт",
    footer: "Дананг и Далат · sistersflowers.vn",
  },
  ko: {
    subject: (ref) => `Sisters Flowers — 주문 접수 ${ref}`,
    preheader: (ref) => `감사합니다. 주문 번호 ${ref}.`,
    heading: "주문을 받았습니다",
    intro: (name, branch) =>
      branch
        ? `안녕하세요${name ? ` ${name}님` : ""}, Sisters Flowers ${branch} 지점으로 주문해 주셔서 감사합니다.`
        : `안녕하세요${name ? ` ${name}님` : ""}, Sisters Flowers에 주문해 주셔서 감사합니다.`,
    statusNote:
      "결제 페이지의 VietQR로 전액을 결제해 주세요. 스튜디오가 입금을 확인하면 주문을 확정하고 꽃다발을 만들기 시작합니다 — 온라인 주문은 부분 선결제를 받지 않습니다. 급한 일은 Zalo 또는 WhatsApp으로 메시지 주세요.",
    branchLabel: "지점",
    sellerLabel: "판매자",
    statusLabel: "상태",
    itemsLabel: "상품",
    totalLabel: "소계",
    deliveryLabel: "배송",
    freeDeliveryNote:
      "꽃 금액이 1,000,000동 이상이라 5km 이내 배송이 무료입니다.",
    addressLabel: "주소",
    phoneLabel: "전화",
    dateLabel: "배송 날짜 / 시간",
    notesLabel: "메모",
    cta: "주문 보기",
    payCta: "VietQR로 결제",
    shopCta: "샵 보기",
    accountCta: "계정 열기",
    footer: "다낭 & 다랏 · sistersflowers.vn",
  },
  zh: {
    subject: (ref) => `Sisters Flowers — 已收到订单 ${ref}`,
    preheader: (ref) => `谢谢。订单号 ${ref}。`,
    heading: "我们已收到您的订单",
    intro: (name, branch) =>
      branch
        ? `您好${name ? `，${name}` : ""}，感谢您在 Sisters Flowers 下单 — ${branch} 门店。`
        : `您好${name ? `，${name}` : ""}，感谢您在 Sisters Flowers 下单。`,
    statusNote:
      "请在付款页用 VietQR 支付全款。工作室看到到账后会确认并开始制作花束 — 线上订单不接受部分预付。如有急事，请通过 Zalo 或 WhatsApp 联系我们。",
    branchLabel: "门店",
    sellerLabel: "销售方",
    statusLabel: "状态",
    itemsLabel: "商品",
    totalLabel: "小计",
    deliveryLabel: "配送",
    freeDeliveryNote:
      "花材满 1,000,000 越南盾，5 公里内免费配送。",
    addressLabel: "地址",
    phoneLabel: "电话",
    dateLabel: "配送日期 / 时间",
    notesLabel: "备注",
    cta: "查看订单",
    payCta: "使用 VietQR 付款",
    shopCta: "浏览商店",
    accountCta: "打开账户",
    footer: "岘港与大叻 · sistersflowers.vn",
  },
};

/** Studio order alert — VI for local guests, EN for all other storefront locales. */
const orderStudioVi: OrderStudioCopy = {
  subject: (ref, name) => `Đơn mới ${ref} — ${name}`,
  preheader: (ref) => `Đơn Sisters Flowers mới ${ref}`,
  heading: (branch) =>
    branch ? `Đơn shop mới — ${branch}` : "Đơn shop mới",
  intro: (branch) =>
    branch
      ? `Khách vừa gửi đơn mới cho chi nhánh ${branch}. Chi tiết bên dưới — đừng nhầm với thành phố kia.`
      : "Khách vừa gửi đơn mới. Chi tiết bên dưới.",
  openAdmin: "Mở đơn trong admin",
  branchLabel: "Chi nhánh",
  referenceLabel: "Mã đơn",
  localeLabel: "Ngôn ngữ khách",
  fulfillmentLabel: "Hình thức",
  paymentMethodLabel: "Thanh toán",
  buyerLabel: "Người mua (trả tiền)",
  receiverLabel: "Người nhận (quà)",
  receiverSameAsBuyer: "Trùng người mua (không có người nhận riêng)",
  anonymousToRecipient: "Ẩn danh với người nhận",
  addressLabel: "Địa chỉ",
  zoneLabel: "Khu vực",
  deliveryWhenLabel: "Giao lúc",
  hotelRoomLabel: "Khách sạn / phòng",
  handwrittenCardLabel: "Thiệp viết tay",
  handwrittenCardBanner:
    "Cần viết thiệp tay — nội dung nằm trong bảng bên dưới. Không bỏ qua.",
  handwrittenCardWrite: "VIẾT ĐOẠN NÀY LÊN THIỆP",
  handwrittenCardNone: "— (không đặt / không có nội dung)",
  notesLabel: "Ghi chú",
  totalLabel: "Tổng",
  studioDeskLabel: "Quầy studio",
  itemsLabel: "Sản phẩm",
};

const orderStudioEn: OrderStudioCopy = {
  subject: (ref, name) => `New order ${ref} — ${name}`,
  preheader: (ref) => `New Sisters Flowers order ${ref}`,
  heading: (branch) =>
    branch ? `New shop order — ${branch}` : "New shop order",
  intro: (branch) =>
    branch
      ? `A guest just placed an order for ${branch}. Details below — do not mix up with the other city.`
      : "A guest just placed an order. Details below.",
  openAdmin: "Open order in admin",
  branchLabel: "Branch",
  referenceLabel: "Reference",
  localeLabel: "Customer language",
  fulfillmentLabel: "Fulfillment",
  paymentMethodLabel: "Payment",
  buyerLabel: "Buyer (pays)",
  receiverLabel: "Recipient (gift)",
  receiverSameAsBuyer: "Same as buyer (no separate recipient)",
  anonymousToRecipient: "Anonymous to recipient",
  addressLabel: "Address",
  zoneLabel: "Zone",
  deliveryWhenLabel: "Deliver at",
  hotelRoomLabel: "Hotel / room",
  handwrittenCardLabel: "Handwritten card",
  handwrittenCardBanner:
    "Handwritten card required — text is in the table below. Do not skip.",
  handwrittenCardWrite: "WRITE THIS ON THE CARD",
  handwrittenCardNone: "— (none / empty)",
  notesLabel: "Notes",
  totalLabel: "Total",
  studioDeskLabel: "Studio desk",
  itemsLabel: "Items",
};

const auth: Record<Locale, AuthCopy> = {
  vi: {
    welcomeSubject: "Chào mừng đến Sisters Flowers",
    welcomeHeading: "Tài khoản đã sẵn sàng",
    welcomeIntro: (name) =>
      `Xin chào ${name || "bạn"}, cảm ơn bạn đã tạo tài khoản Sisters Flowers.`,
    welcomeBody:
      "Bạn có thể lưu đơn hàng, đặt nhanh hơn và theo dõi các bó hoa yêu thích.",
    verifySubject: "Xác nhận email Sisters Flowers",
    verifyHeading: "Xác nhận địa chỉ email",
    verifyIntro:
      "Nhấn nút bên dưới để xác nhận email và kích hoạt tài khoản của bạn.",
    verifyCta: "Xác nhận email",
    verifyHint: "Nếu bạn không tạo tài khoản, hãy bỏ qua thư này.",
    accountCta: "Vào tài khoản",
  },
  en: {
    welcomeSubject: "Welcome to Sisters Flowers",
    welcomeHeading: "Your account is ready",
    welcomeIntro: (name) =>
      `Hi ${name || "there"}, thank you for joining Sisters Flowers.`,
    welcomeBody:
      "You can save orders, check out faster, and keep your favourite bouquets close.",
    verifySubject: "Confirm your Sisters Flowers email",
    verifyHeading: "Confirm your email",
    verifyIntro:
      "Tap the button below to verify your email and activate your account.",
    verifyCta: "Confirm email",
    verifyHint: "If you did not create an account, you can ignore this email.",
    accountCta: "Open account",
  },
  ru: {
    welcomeSubject: "Добро пожаловать в Sisters Flowers",
    welcomeHeading: "Аккаунт готов",
    welcomeIntro: (name) =>
      `Здравствуйте${name ? `, ${name}` : ""}, спасибо, что создали аккаунт Sisters Flowers.`,
    welcomeBody:
      "Вы можете сохранять заказы, оформлять быстрее и следить за любимыми букетами.",
    verifySubject: "Подтвердите email Sisters Flowers",
    verifyHeading: "Подтвердите адрес email",
    verifyIntro:
      "Нажмите кнопку ниже, чтобы подтвердить email и активировать аккаунт.",
    verifyCta: "Подтвердить email",
    verifyHint: "Если вы не создавали аккаунт, просто проигнорируйте это письмо.",
    accountCta: "Открыть аккаунт",
  },
  ko: {
    welcomeSubject: "Sisters Flowers에 오신 것을 환영합니다",
    welcomeHeading: "계정이 준비되었습니다",
    welcomeIntro: (name) =>
      `안녕하세요${name ? ` ${name}님` : ""}, Sisters Flowers 계정을 만들어 주셔서 감사합니다.`,
    welcomeBody:
      "주문을 저장하고, 더 빠르게 결제하며, 좋아하는 꽃다발을 가까이 둘 수 있습니다.",
    verifySubject: "Sisters Flowers 이메일 확인",
    verifyHeading: "이메일 주소를 확인하세요",
    verifyIntro:
      "아래 버튼을 눌러 이메일을 확인하고 계정을 활성화하세요.",
    verifyCta: "이메일 확인",
    verifyHint: "계정을 만들지 않으셨다면 이 메일을 무시하셔도 됩니다.",
    accountCta: "계정 열기",
  },
  zh: {
    welcomeSubject: "欢迎加入 Sisters Flowers",
    welcomeHeading: "账户已就绪",
    welcomeIntro: (name) =>
      `您好${name ? `，${name}` : ""}，感谢您注册 Sisters Flowers 账户。`,
    welcomeBody: "您可以保存订单、更快结账，并收藏喜爱的花束。",
    verifySubject: "确认您的 Sisters Flowers 邮箱",
    verifyHeading: "确认邮箱地址",
    verifyIntro: "点击下方按钮验证邮箱并激活账户。",
    verifyCta: "确认邮箱",
    verifyHint: "如果您没有创建账户，可以忽略此邮件。",
    accountCta: "打开账户",
  },
};

const statusCopy: Record<Locale, Record<string, StatusPack>> = {
  en: {
    accepted: {
      subject: (ref) => `Sisters Flowers — order ${ref} accepted`,
      heading: "Order accepted",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, the ${branch} studio accepted your order and will prepare it after payment is complete.`
          : `Hi ${name || "there"}, the studio accepted your order and will prepare it after payment is complete.`,
      support:
        "Questions? Reply to this email, or message us on Zalo or WhatsApp for anything urgent.",
    },
    payment_accepted: {
      subject: (ref) => `Sisters Flowers — payment received ${ref}`,
      heading: "Payment received",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, we received your full payment for order at ${branch}. The studio is starting your bouquet now.`
          : `Hi ${name || "there"}, we received your full payment. The studio is starting your bouquet now.`,
      support:
        "This confirms the transfer — not a VAT invoice. Questions? Reply or message Zalo / WhatsApp.",
    },
    ready: {
      subject: (ref) => `Sisters Flowers — order ${ref} ready`,
      heading: "Your order is ready",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, your ${branch} order is ready.`
          : `Hi ${name || "there"}, your order is ready.`,
      support:
        "Questions? Reply to this email, or message us on Zalo or WhatsApp for anything urgent.",
    },
    ready_pickup: {
      subject: (ref) => `Sisters Flowers — ready for pickup ${ref}`,
      heading: "Ready for pickup",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, your bouquet is ready at the ${branch} studio — you can collect it now.`
          : `Hi ${name || "there"}, your bouquet is ready at the studio — you can collect it now.`,
      support:
        "Bring your order reference when you arrive. Questions? Zalo or WhatsApp.",
    },
    ready_ship: {
      subject: (ref) => `Sisters Flowers — ready to deliver ${ref}`,
      heading: "Ready for delivery",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, your ${branch} bouquet is packed and ready — we are arranging delivery.`
          : `Hi ${name || "there"}, your bouquet is packed and ready — we are arranging delivery.`,
      support:
        "You will get another note when it is on the way. Questions? Zalo or WhatsApp.",
    },
    dispatched: {
      subject: (ref) => `Sisters Flowers — on the way ${ref}`,
      heading: "On the way",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, your ${branch} order is out for delivery.`
          : `Hi ${name || "there"}, your order is out for delivery.`,
      support:
        "Questions? Reply to this email, or message us on Zalo or WhatsApp for anything urgent.",
    },
    completed: {
      subject: (ref) => `Sisters Flowers — order ${ref} completed`,
      heading: "Order completed",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, your ${branch} order is complete. Thank you.`
          : `Hi ${name || "there"}, your order is complete. Thank you.`,
      support:
        "Questions? Reply to this email, or message us on Zalo or WhatsApp for anything urgent.",
    },
    cancelled: {
      subject: (ref) => `Sisters Flowers — order ${ref} cancelled`,
      heading: "Order cancelled",
      intro: (name, branch) =>
        branch
          ? `Hi ${name || "there"}, your ${branch} order was cancelled.`
          : `Hi ${name || "there"}, your order was cancelled.`,
      support:
        "Questions? Reply to this email, or message us on Zalo or WhatsApp for anything urgent.",
    },
  },
  vi: {
    accepted: {
      subject: (ref) => `Sisters Flowers — đã nhận đơn ${ref}`,
      heading: "Đơn đã được nhận",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, studio ${branch} đã nhận đơn và sẽ làm hoa sau khi thanh toán đủ.`
          : `Xin chào ${name || "bạn"}, studio đã nhận đơn và sẽ làm hoa sau khi thanh toán đủ.`,
      support:
        "Cần hỗ trợ? Trả lời email này, hoặc nếu gấp — nhắn Zalo hoặc WhatsApp.",
    },
    payment_accepted: {
      subject: (ref) => `Sisters Flowers — đã nhận thanh toán ${ref}`,
      heading: "Đã nhận thanh toán",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, chúng tôi đã nhận đủ thanh toán cho đơn ${branch}. Studio bắt đầu làm bó hoa ngay.`
          : `Xin chào ${name || "bạn"}, chúng tôi đã nhận đủ thanh toán. Studio bắt đầu làm bó hoa ngay.`,
      support:
        "Đây là xác nhận chuyển khoản — chưa phải hóa đơn VAT. Cần hỗ trợ? Zalo / WhatsApp.",
    },
    ready: {
      subject: (ref) => `Sisters Flowers — đơn ${ref} sẵn sàng`,
      heading: "Đơn đã sẵn sàng",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, đơn ${branch} của bạn đã sẵn sàng.`
          : `Xin chào ${name || "bạn"}, đơn hàng của bạn đã sẵn sàng.`,
      support:
        "Cần hỗ trợ? Trả lời email này, hoặc nếu gấp — nhắn Zalo hoặc WhatsApp.",
    },
    ready_pickup: {
      subject: (ref) => `Sisters Flowers — sẵn sàng nhận ${ref}`,
      heading: "Sẵn sàng nhận tại studio",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, bó hoa đã sẵn sàng tại studio ${branch} — bạn có thể đến nhận.`
          : `Xin chào ${name || "bạn"}, bó hoa đã sẵn sàng tại studio — bạn có thể đến nhận.`,
      support: "Mang theo mã đơn khi đến. Cần hỗ trợ? Zalo hoặc WhatsApp.",
    },
    ready_ship: {
      subject: (ref) => `Sisters Flowers — sẵn sàng giao ${ref}`,
      heading: "Sẵn sàng giao hàng",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, bó hoa ${branch} đã đóng gói xong — chúng tôi đang sắp xếp giao.`
          : `Xin chào ${name || "bạn"}, bó hoa đã đóng gói xong — chúng tôi đang sắp xếp giao.`,
      support:
        "Bạn sẽ nhận thêm tin khi đơn đang trên đường. Cần hỗ trợ? Zalo / WhatsApp.",
    },
    dispatched: {
      subject: (ref) => `Sisters Flowers — đang giao ${ref}`,
      heading: "Đang trên đường giao",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, đơn ${branch} đang được giao.`
          : `Xin chào ${name || "bạn"}, đơn hàng đang được giao.`,
      support:
        "Cần hỗ trợ? Trả lời email này, hoặc nếu gấp — nhắn Zalo hoặc WhatsApp.",
    },
    completed: {
      subject: (ref) => `Sisters Flowers — hoàn tất ${ref}`,
      heading: "Đơn đã hoàn tất",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, đơn ${branch} đã hoàn tất. Cảm ơn bạn.`
          : `Xin chào ${name || "bạn"}, đơn hàng đã hoàn tất. Cảm ơn bạn.`,
      support:
        "Cần hỗ trợ? Trả lời email này, hoặc nếu gấp — nhắn Zalo hoặc WhatsApp.",
    },
    cancelled: {
      subject: (ref) => `Sisters Flowers — đã hủy ${ref}`,
      heading: "Đơn đã hủy",
      intro: (name, branch) =>
        branch
          ? `Xin chào ${name || "bạn"}, đơn ${branch} đã được hủy.`
          : `Xin chào ${name || "bạn"}, đơn hàng đã được hủy.`,
      support:
        "Cần hỗ trợ? Trả lời email này, hoặc nếu gấp — nhắn Zalo hoặc WhatsApp.",
    },
  },
  ru: {
    accepted: {
      subject: (ref) => `Sisters Flowers — заказ ${ref} принят`,
      heading: "Заказ принят",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, студия ${branch} приняла ваш заказ и начнёт готовить его после полной оплаты.`
          : `Здравствуйте${name ? `, ${name}` : ""}, студия приняла ваш заказ и начнёт готовить его после полной оплаты.`,
      support:
        "Вопросы? Ответьте на это письмо или напишите в Zalo / WhatsApp, если срочно.",
    },
    payment_accepted: {
      subject: (ref) => `Sisters Flowers — оплата получена ${ref}`,
      heading: "Оплата получена",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, мы получили полную оплату заказа в ${branch}. Студия уже начинает собирать букет.`
          : `Здравствуйте${name ? `, ${name}` : ""}, мы получили полную оплату. Студия уже начинает собирать букет.`,
      support:
        "Это подтверждение перевода — не НДС-счёт. Вопросы? Zalo / WhatsApp.",
    },
    ready: {
      subject: (ref) => `Sisters Flowers — заказ ${ref} готов`,
      heading: "Заказ готов",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, ваш заказ в ${branch} готов.`
          : `Здравствуйте${name ? `, ${name}` : ""}, ваш заказ готов.`,
      support:
        "Вопросы? Ответьте на это письмо или напишите в Zalo / WhatsApp, если срочно.",
    },
    ready_pickup: {
      subject: (ref) => `Sisters Flowers — готов к самовывозу ${ref}`,
      heading: "Готов к самовывозу",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, букет готов в студии ${branch} — можете забрать.`
          : `Здравствуйте${name ? `, ${name}` : ""}, букет готов в студии — можете забрать.`,
      support: "Возьмите с собой номер заказа. Вопросы? Zalo или WhatsApp.",
    },
    ready_ship: {
      subject: (ref) => `Sisters Flowers — готов к доставке ${ref}`,
      heading: "Готов к доставке",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, букет ${branch} упакован — организуем доставку.`
          : `Здравствуйте${name ? `, ${name}` : ""}, букет упакован — организуем доставку.`,
      support:
        "Мы напишем ещё раз, когда заказ будет в пути. Вопросы? Zalo / WhatsApp.",
    },
    dispatched: {
      subject: (ref) => `Sisters Flowers — в доставке ${ref}`,
      heading: "В пути",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, заказ ${branch} уже в доставке.`
          : `Здравствуйте${name ? `, ${name}` : ""}, ваш заказ уже в доставке.`,
      support:
        "Вопросы? Ответьте на это письмо или напишите в Zalo / WhatsApp, если срочно.",
    },
    completed: {
      subject: (ref) => `Sisters Flowers — заказ ${ref} завершён`,
      heading: "Заказ завершён",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, заказ ${branch} завершён. Спасибо.`
          : `Здравствуйте${name ? `, ${name}` : ""}, ваш заказ завершён. Спасибо.`,
      support:
        "Вопросы? Ответьте на это письмо или напишите в Zalo / WhatsApp, если срочно.",
    },
    cancelled: {
      subject: (ref) => `Sisters Flowers — заказ ${ref} отменён`,
      heading: "Заказ отменён",
      intro: (name, branch) =>
        branch
          ? `Здравствуйте${name ? `, ${name}` : ""}, заказ ${branch} был отменён.`
          : `Здравствуйте${name ? `, ${name}` : ""}, ваш заказ был отменён.`,
      support:
        "Вопросы? Ответьте на это письмо или напишите в Zalo / WhatsApp, если срочно.",
    },
  },
  ko: {
    accepted: {
      subject: (ref) => `Sisters Flowers — 주문 ${ref} 수락`,
      heading: "주문이 수락되었습니다",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 스튜디오가 주문을 수락했으며 결제 완료 후 준비합니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 스튜디오가 주문을 수락했으며 결제 완료 후 준비합니다.`,
      support:
        "문의가 있으신가요? 이 메일에 답장하거나 급한 일은 Zalo / WhatsApp으로 메시지 주세요.",
    },
    payment_accepted: {
      subject: (ref) => `Sisters Flowers — 결제 확인 ${ref}`,
      heading: "결제가 확인되었습니다",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 주문 전액 결제를 확인했습니다. 스튜디오가 꽃다발을 만들기 시작합니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 전액 결제를 확인했습니다. 스튜디오가 꽃다발을 만들기 시작합니다.`,
      support:
        "이체 확인이며 VAT 세금계산서가 아닙니다. 문의: Zalo / WhatsApp.",
    },
    ready: {
      subject: (ref) => `Sisters Flowers — 주문 ${ref} 준비 완료`,
      heading: "주문이 준비되었습니다",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 주문이 준비되었습니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 주문이 준비되었습니다.`,
      support:
        "문의가 있으신가요? 이 메일에 답장하거나 급한 일은 Zalo / WhatsApp으로 메시지 주세요.",
    },
    ready_pickup: {
      subject: (ref) => `Sisters Flowers — 픽업 준비 완료 ${ref}`,
      heading: "픽업 준비 완료",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, 꽃다발이 ${branch} 스튜디오에서 준비되었습니다 — 지금 수령하실 수 있습니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 꽃다발이 스튜디오에서 준비되었습니다 — 지금 수령하실 수 있습니다.`,
      support: "방문 시 주문 번호를 지참해 주세요. 문의: Zalo / WhatsApp.",
    },
    ready_ship: {
      subject: (ref) => `Sisters Flowers — 배송 준비 완료 ${ref}`,
      heading: "배송 준비 완료",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 꽃다발이 포장되어 배송을 준비하고 있습니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 꽃다발이 포장되어 배송을 준비하고 있습니다.`,
      support:
        "출발하면 다시 알려 드립니다. 문의: Zalo / WhatsApp.",
    },
    dispatched: {
      subject: (ref) => `Sisters Flowers — 배송 중 ${ref}`,
      heading: "배송 중",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 주문이 배송 중입니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 주문이 배송 중입니다.`,
      support:
        "문의가 있으신가요? 이 메일에 답장하거나 급한 일은 Zalo / WhatsApp으로 메시지 주세요.",
    },
    completed: {
      subject: (ref) => `Sisters Flowers — 주문 ${ref} 완료`,
      heading: "주문이 완료되었습니다",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 주문이 완료되었습니다. 감사합니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 주문이 완료되었습니다. 감사합니다.`,
      support:
        "문의가 있으신가요? 이 메일에 답장하거나 급한 일은 Zalo / WhatsApp으로 메시지 주세요.",
    },
    cancelled: {
      subject: (ref) => `Sisters Flowers — 주문 ${ref} 취소`,
      heading: "주문이 취소되었습니다",
      intro: (name, branch) =>
        branch
          ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 주문이 취소되었습니다.`
          : `안녕하세요${name ? ` ${name}님` : ""}, 주문이 취소되었습니다.`,
      support:
        "문의가 있으신가요? 이 메일에 답장하거나 급한 일은 Zalo / WhatsApp으로 메시지 주세요.",
    },
  },
  zh: {
    accepted: {
      subject: (ref) => `Sisters Flowers — 订单 ${ref} 已接单`,
      heading: "订单已接单",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，${branch} 工作室已接单，将在全款到账后开始制作。`
          : `您好${name ? `，${name}` : ""}，工作室已接单，将在全款到账后开始制作。`,
      support: "有问题请回复此邮件；急事可通过 Zalo 或 WhatsApp 联系我们。",
    },
    payment_accepted: {
      subject: (ref) => `Sisters Flowers — 已收到付款 ${ref}`,
      heading: "已收到付款",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，我们已收到 ${branch} 订单的全款。工作室正在开始制作花束。`
          : `您好${name ? `，${name}` : ""}，我们已收到全款。工作室正在开始制作花束。`,
      support: "这是转账确认，不是增值税发票。咨询：Zalo / WhatsApp。",
    },
    ready: {
      subject: (ref) => `Sisters Flowers — 订单 ${ref} 已就绪`,
      heading: "订单已就绪",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，您的 ${branch} 订单已就绪。`
          : `您好${name ? `，${name}` : ""}，您的订单已就绪。`,
      support: "有问题请回复此邮件；急事可通过 Zalo 或 WhatsApp 联系我们。",
    },
    ready_pickup: {
      subject: (ref) => `Sisters Flowers — 可自取 ${ref}`,
      heading: "可到店自取",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，花束已在 ${branch} 工作室准备好 — 现在可以领取。`
          : `您好${name ? `，${name}` : ""}，花束已在工作室准备好 — 现在可以领取。`,
      support: "到店请携带订单号。咨询：Zalo / WhatsApp。",
    },
    ready_ship: {
      subject: (ref) => `Sisters Flowers — 待配送 ${ref}`,
      heading: "待配送",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，${branch} 花束已打包完毕 — 我们正在安排配送。`
          : `您好${name ? `，${name}` : ""}，花束已打包完毕 — 我们正在安排配送。`,
      support: "出发后会再通知您。咨询：Zalo / WhatsApp。",
    },
    dispatched: {
      subject: (ref) => `Sisters Flowers — 配送中 ${ref}`,
      heading: "配送中",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，您的 ${branch} 订单正在配送。`
          : `您好${name ? `，${name}` : ""}，您的订单正在配送。`,
      support: "有问题请回复此邮件；急事可通过 Zalo 或 WhatsApp 联系我们。",
    },
    completed: {
      subject: (ref) => `Sisters Flowers — 订单 ${ref} 已完成`,
      heading: "订单已完成",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，您的 ${branch} 订单已完成。谢谢。`
          : `您好${name ? `，${name}` : ""}，您的订单已完成。谢谢。`,
      support: "有问题请回复此邮件；急事可通过 Zalo 或 WhatsApp 联系我们。",
    },
    cancelled: {
      subject: (ref) => `Sisters Flowers — 订单 ${ref} 已取消`,
      heading: "订单已取消",
      intro: (name, branch) =>
        branch
          ? `您好${name ? `，${name}` : ""}，您的 ${branch} 订单已取消。`
          : `您好${name ? `，${name}` : ""}，您的订单已取消。`,
      support: "有问题请回复此邮件；急事可通过 Zalo 或 WhatsApp 联系我们。",
    },
  },
};

const inquiry: Record<Locale, InquiryCopy> = {
  vi: {
    ackSubject: "Sisters Flowers đã nhận yêu cầu của bạn",
    ackHeading: "Cảm ơn bạn đã liên hệ",
    ackIntro: (name, branch) =>
      branch
        ? `Xin chào ${name || "bạn"}, chúng tôi đã nhận yêu cầu cho studio ${branch} và sẽ phản hồi sớm.`
        : `Xin chào ${name || "bạn"}, chúng tôi đã nhận yêu cầu và sẽ phản hồi sớm.`,
    ackBody:
      "Studio đọc mọi tin nhắn. Nếu cần gấp, hãy nhắn Zalo hoặc WhatsApp.",
    shopCta: "Xem cửa hàng",
    studioSubject: (variant, name) => `Yêu cầu ${variant} mới — ${name}`,
    studioHeading: (branch) =>
      branch ? `Yêu cầu khách hàng mới — ${branch}` : "Yêu cầu khách hàng mới",
    studioIntro: (branch) =>
      branch
        ? `Khách vừa gửi yêu cầu mới cho chi nhánh ${branch}. Chi tiết bên dưới — đừng nhầm với thành phố kia.`
        : "Khách vừa gửi yêu cầu mới. Chi tiết bên dưới.",
    studioOpen: "Mở danh sách yêu cầu",
    studioTypeLabel: "Loại",
    studioNameLabel: "Tên",
    studioEmailLabel: "Email",
    studioPhoneLabel: "Điện thoại",
    studioDateLabel: "Ngày",
    studioHotelLabel: "Khách sạn",
    studioVenueLabel: "Địa điểm",
    studioMessageLabel: "Nội dung",
    studioBranchLabel: "Chi nhánh",
  },
  en: {
    ackSubject: "We received your Sisters Flowers request",
    ackHeading: "Thank you for writing",
    ackIntro: (name, branch) =>
      branch
        ? `Hi ${name || "there"}, we received your request for our ${branch} studio and will reply soon.`
        : `Hi ${name || "there"}, we received your request and will reply soon.`,
    ackBody:
      "Our studio team reads every message. For anything urgent, message us on Zalo or WhatsApp.",
    shopCta: "Browse shop",
    studioSubject: (variant, name) => `New ${variant} inquiry — ${name}`,
    studioHeading: (branch) =>
      branch ? `New customer inquiry — ${branch}` : "New customer inquiry",
    studioIntro: (branch) =>
      branch
        ? `A customer sent a new inquiry for the ${branch} branch. Details below — do not mix with the other city.`
        : "A customer sent a new inquiry. Details below.",
    studioOpen: "Open inquiries",
    studioTypeLabel: "Type",
    studioNameLabel: "Name",
    studioEmailLabel: "Email",
    studioPhoneLabel: "Phone",
    studioDateLabel: "Date",
    studioHotelLabel: "Hotel",
    studioVenueLabel: "Venue",
    studioMessageLabel: "Message",
    studioBranchLabel: "Branch",
  },
  ru: {
    ackSubject: "Sisters Flowers получила ваш запрос",
    ackHeading: "Спасибо за сообщение",
    ackIntro: (name, branch) =>
      branch
        ? `Здравствуйте${name ? `, ${name}` : ""}, мы получили запрос для студии ${branch} и скоро ответим.`
        : `Здравствуйте${name ? `, ${name}` : ""}, мы получили ваш запрос и скоро ответим.`,
    ackBody:
      "Команда студии читает каждое сообщение. Срочно — напишите в Zalo или WhatsApp.",
    shopCta: "В магазин",
    studioSubject: (variant, name) => `Новый запрос ${variant} — ${name}`,
    studioHeading: (branch) =>
      branch ? `Новый запрос клиента — ${branch}` : "Новый запрос клиента",
    studioIntro: (branch) =>
      branch
        ? `Клиент отправил новый запрос для филиала ${branch}. Подробности ниже.`
        : "Клиент отправил новый запрос. Подробности ниже.",
    studioOpen: "Открыть запросы",
    studioTypeLabel: "Тип",
    studioNameLabel: "Имя",
    studioEmailLabel: "Email",
    studioPhoneLabel: "Телефон",
    studioDateLabel: "Дата",
    studioHotelLabel: "Отель",
    studioVenueLabel: "Место",
    studioMessageLabel: "Сообщение",
    studioBranchLabel: "Филиал",
  },
  ko: {
    ackSubject: "Sisters Flowers가 요청을 받았습니다",
    ackHeading: "문의해 주셔서 감사합니다",
    ackIntro: (name, branch) =>
      branch
        ? `안녕하세요${name ? ` ${name}님` : ""}, ${branch} 스튜디오 요청을 받았으며 곧 답변드리겠습니다.`
        : `안녕하세요${name ? ` ${name}님` : ""}, 요청을 받았으며 곧 답변드리겠습니다.`,
    ackBody:
      "스튜디오 팀이 모든 메시지를 확인합니다. 급한 일은 Zalo 또는 WhatsApp으로 연락해 주세요.",
    shopCta: "샵 보기",
    studioSubject: (variant, name) => `새 ${variant} 문의 — ${name}`,
    studioHeading: (branch) =>
      branch ? `새 고객 문의 — ${branch}` : "새 고객 문의",
    studioIntro: (branch) =>
      branch
        ? `고객이 ${branch} 지점으로 새 문의를 보냈습니다. 아래 상세 내용을 확인하세요.`
        : "고객이 새 문의를 보냈습니다. 아래 상세 내용을 확인하세요.",
    studioOpen: "문의 열기",
    studioTypeLabel: "유형",
    studioNameLabel: "이름",
    studioEmailLabel: "이메일",
    studioPhoneLabel: "전화",
    studioDateLabel: "날짜",
    studioHotelLabel: "호텔",
    studioVenueLabel: "장소",
    studioMessageLabel: "메시지",
    studioBranchLabel: "지점",
  },
  zh: {
    ackSubject: "Sisters Flowers 已收到您的请求",
    ackHeading: "感谢您的来信",
    ackIntro: (name, branch) =>
      branch
        ? `您好${name ? `，${name}` : ""}，我们已收到发往 ${branch} 工作室的请求，会尽快回复。`
        : `您好${name ? `，${name}` : ""}，我们已收到您的请求，会尽快回复。`,
    ackBody:
      "工作室会阅读每一条消息。如有急事，请通过 Zalo 或 WhatsApp 联系我们。",
    shopCta: "浏览商店",
    studioSubject: (variant, name) => `新的 ${variant} 咨询 — ${name}`,
    studioHeading: (branch) =>
      branch ? `新客户咨询 — ${branch}` : "新客户咨询",
    studioIntro: (branch) =>
      branch
        ? `客户向 ${branch} 门店发送了新咨询。详情如下 — 请勿与另一城市混淆。`
        : "客户发送了新咨询。详情如下。",
    studioOpen: "打开咨询列表",
    studioTypeLabel: "类型",
    studioNameLabel: "姓名",
    studioEmailLabel: "邮箱",
    studioPhoneLabel: "电话",
    studioDateLabel: "日期",
    studioHotelLabel: "酒店",
    studioVenueLabel: "场地",
    studioMessageLabel: "留言",
    studioBranchLabel: "门店",
  },
};

const studioPaymentVi: StudioPaymentCopy = {
  subject: (ref) => `ĐÃ THANH TOÁN ${ref} — bắt đầu làm hoa`,
  depositSubject: (ref) => `CỌC ${ref} — có thể bắt đầu`,
  preheader: (ref) => `Đã thanh toán · bắt đầu sản xuất · ${ref}`,
  depositPreheader: (ref) => `Đã nhận cọc · ${ref}`,
  heading: "Đã xác nhận thanh toán — bắt đầu làm hoa",
  depositHeading: "Đã nhận cọc — có thể bắt đầu làm",
  nextPickup: "Chuẩn bị bó hoa để khách nhận tại studio.",
  nextDelivery: "Chuẩn bị bó hoa, rồi sắp xếp Grab khi sẵn sàng giao.",
  branchLabel: "Chi nhánh",
  referenceLabel: "Mã đơn",
  customerLabel: "Khách",
  phoneLabel: "Điện thoại",
  amountLabel: "Số tiền vừa nhận",
  remainLabel: "Còn lại",
  totalLabel: "Tổng đơn",
  fulfillmentLabel: "Hình thức",
  statusLabel: "Trạng thái đơn",
  openOrder: "Mở đơn",
};

const studioPaymentEn: StudioPaymentCopy = {
  subject: (ref) => `PAID ${ref} — start arranging`,
  depositSubject: (ref) => `DEPOSIT ${ref} — can start`,
  preheader: (ref) => `Payment confirmed · start production · ${ref}`,
  depositPreheader: (ref) => `Deposit received · ${ref}`,
  heading: "Payment confirmed — start arranging",
  depositHeading: "Deposit received — production can start",
  nextPickup: "Prepare the bouquet for studio pickup.",
  nextDelivery: "Prepare the bouquet, then arrange Grab when ready to deliver.",
  branchLabel: "Branch",
  referenceLabel: "Reference",
  customerLabel: "Customer",
  phoneLabel: "Phone",
  amountLabel: "Amount just received",
  remainLabel: "Remaining",
  totalLabel: "Order total",
  fulfillmentLabel: "Fulfillment",
  statusLabel: "Order status",
  openOrder: "Open order",
};

export function orderCustomerCopy(locale: Locale) {
  return orderCustomer[locale] ?? orderCustomer.en;
}

export function orderStudioCopy(staffLocale: Locale = "vi") {
  return staffLocale === "vi" ? orderStudioVi : orderStudioEn;
}

export function authCopy(locale: Locale) {
  return auth[locale] ?? auth.en;
}

export function orderStatusCopy(locale: Locale, status: string) {
  const pack =
    statusCopy[locale]?.[status] ||
    statusCopy.en[status] ||
    statusCopy.en.accepted;
  return {
    ...pack,
    footer: orderCustomerCopy(locale).footer,
    cta: orderCustomerCopy(locale).cta,
    branchLabel: orderCustomerCopy(locale).branchLabel,
    statusLabel: orderCustomerCopy(locale).statusLabel,
  };
}

export function inquiryCopy(locale: Locale) {
  return inquiry[locale] ?? inquiry.en;
}

/** Studio inquiry emails — VI if guest wrote in Vietnamese, else EN. */
export function inquiryStudioCopy(staffLocale: Locale = "vi") {
  return staffLocale === "vi" ? inquiry.vi : inquiry.en;
}

export function studioPaymentCopy(staffLocale: Locale = "vi") {
  return staffLocale === "vi" ? studioPaymentVi : studioPaymentEn;
}

export function formatVnd(amount: number, locale: Locale) {
  const tag =
    (
      {
        vi: "vi-VN",
        en: "en-US",
        ru: "ru-RU",
        ko: "ko-KR",
        zh: "zh-CN",
      } as const
    )[locale] || "en-US";
  try {
    return new Intl.NumberFormat(tag, {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("en-US")} ₫`;
  }
}
