import type { Locale } from "@/i18n/config";

export type BillCopy = {
  title: string;
  notVat: string;
  seller: string;
  sellerPending: string;
  taxCode: string;
  hq: string;
  branch: string;
  customer: string;
  phone: string;
  address: string;
  when: string;
  item: string;
  qty: string;
  price: string;
  amount: string;
  subtotal: string;
  delivery: string;
  freeDeliveryNote: string;
  total: string;
  paid: string;
  deposit: string;
  remain: string;
  payment: string;
  pickup: string;
  deliveryMethod: string;
  download: string;
  emailSubject: (code: string) => string;
  emailIntro: (name: string, code: string) => string;
  shareText: (code: string, total: string, url: string) => string;
};

export const billCopy: Record<Locale, BillCopy> = {
  vi: {
    title: "Biên nhận đơn hàng",
    notVat: "Đây là biên nhận đơn hàng, không phải hóa đơn GTGT điện tử.",
    seller: "Đơn vị bán",
    sellerPending: "Người bán của đơn này chưa được xác nhận trên biên nhận lịch sử.",
    taxCode: "MST",
    hq: "Trụ sở",
    branch: "Chi nhánh",
    customer: "Khách hàng",
    phone: "Điện thoại",
    address: "Địa chỉ",
    when: "Giao / nhận",
    item: "Sản phẩm",
    qty: "SL",
    price: "Đơn giá",
    amount: "Thành tiền",
    subtotal: "Tạm tính",
    delivery: "Phí giao",
    freeDeliveryNote:
      "Giao miễn phí trong 5 km vì tiền hoa từ 1.000.000 ₫.",
    total: "Tổng cộng",
    paid: "Đã thanh toán",
    deposit: "Đã đặt cọc",
    remain: "Còn lại",
    payment: "Thanh toán",
    pickup: "Nhận tại cửa hàng",
    deliveryMethod: "Giao hàng",
    download: "Tải PDF",
    emailSubject: (code) => `Sisters Flowers — biên nhận ${code}`,
    emailIntro: (name, code) =>
      `Xin chào ${name || "bạn"}, gửi kèm biên nhận đơn ${code}.`,
    shareText: (code, total, url) =>
      `Sisters Flowers — biên nhận ${code}, tổng ${total}. ${url}`,
  },
  en: {
    title: "Order receipt",
    notVat: "This is an order receipt, not a VAT e-invoice.",
    seller: "Seller",
    sellerPending: "The seller for this historical receipt is not confirmed.",
    taxCode: "Tax code",
    hq: "Head office",
    branch: "Branch",
    customer: "Customer",
    phone: "Phone",
    address: "Address",
    when: "Delivery / pickup",
    item: "Item",
    qty: "Qty",
    price: "Price",
    amount: "Amount",
    subtotal: "Subtotal",
    delivery: "Delivery",
    freeDeliveryNote:
      "Free delivery within 5 km because the flowers are from 1,000,000 VND.",
    total: "Total",
    paid: "Paid",
    deposit: "Deposit",
    remain: "Remaining",
    payment: "Payment",
    pickup: "Pickup",
    deliveryMethod: "Delivery",
    download: "Download PDF",
    emailSubject: (code) => `Sisters Flowers — receipt ${code}`,
    emailIntro: (name, code) =>
      `Hi ${name || "there"}, your receipt for order ${code} is attached.`,
    shareText: (code, total, url) =>
      `Sisters Flowers — receipt ${code}, total ${total}. ${url}`,
  },
  ru: {
    title: "Квитанция заказа",
    notVat: "Это квитанция заказа, а не электронный счёт НДС.",
    seller: "Продавец",
    sellerPending: "Продавец для этой исторической квитанции не подтверждён.",
    taxCode: "ИНН",
    hq: "Юридический адрес",
    branch: "Филиал",
    customer: "Клиент",
    phone: "Телефон",
    address: "Адрес",
    when: "Доставка / самовывоз",
    item: "Товар",
    qty: "Кол-во",
    price: "Цена",
    amount: "Сумма",
    subtotal: "Подытог",
    delivery: "Доставка",
    freeDeliveryNote:
      "Бесплатная доставка в пределах 5 км, потому что цветы стоят от 1 000 000 донгов.",
    total: "Итого",
    paid: "Оплачено",
    deposit: "Задаток",
    remain: "Остаток",
    payment: "Оплата",
    pickup: "Самовывоз",
    deliveryMethod: "Доставка",
    download: "Скачать PDF",
    emailSubject: (code) => `Sisters Flowers — квитанция ${code}`,
    emailIntro: (name, code) =>
      `Здравствуйте${name ? `, ${name}` : ""}, квитанция заказа ${code} во вложении.`,
    shareText: (code, total, url) =>
      `Sisters Flowers — квитанция ${code}, итого ${total}. ${url}`,
  },
  ko: {
    title: "주문 영수증",
    notVat: "이 문서는 주문 영수증이며 부가세 전자세금계산서가 아닙니다.",
    seller: "판매자",
    sellerPending: "이 과거 영수증의 판매자가 확인되지 않았습니다.",
    taxCode: "세금코드",
    hq: "본사",
    branch: "지점",
    customer: "고객",
    phone: "전화",
    address: "주소",
    when: "배달 / 픽업",
    item: "상품",
    qty: "수량",
    price: "단가",
    amount: "금액",
    subtotal: "소계",
    delivery: "배달비",
    freeDeliveryNote:
      "꽃 금액이 1,000,000동 이상이라 5km 이내 배송이 무료입니다.",
    total: "합계",
    paid: "결제 완료",
    deposit: "계약금",
    remain: "잔액",
    payment: "결제",
    pickup: "픽업",
    deliveryMethod: "배달",
    download: "PDF 받기",
    emailSubject: (code) => `Sisters Flowers — 영수증 ${code}`,
    emailIntro: (name, code) =>
      `안녕하세요${name ? ` ${name}님` : ""}, 주문 ${code} 영수증을 첨부합니다.`,
    shareText: (code, total, url) =>
      `Sisters Flowers — 영수증 ${code}, 합계 ${total}. ${url}`,
  },
  zh: {
    title: "订单收据",
    notVat: "此为订单收据，不是增值税电子发票。",
    seller: "卖方",
    sellerPending: "此历史收据的销售方尚未确认。",
    taxCode: "税号",
    hq: "总部",
    branch: "门店",
    customer: "客户",
    phone: "电话",
    address: "地址",
    when: "配送 / 自取",
    item: "商品",
    qty: "数量",
    price: "单价",
    amount: "金额",
    subtotal: "小计",
    delivery: "配送费",
    freeDeliveryNote:
      "花材满 1,000,000 越南盾，5 公里内免费配送。",
    total: "合计",
    paid: "已付款",
    deposit: "已付定金",
    remain: "余款",
    payment: "付款",
    pickup: "到店自取",
    deliveryMethod: "配送",
    download: "下载 PDF",
    emailSubject: (code) => `Sisters Flowers — 收据 ${code}`,
    emailIntro: (name, code) =>
      `您好${name ? `，${name}` : ""}，订单 ${code} 的收据见附件。`,
    shareText: (code, total, url) =>
      `Sisters Flowers — 收据 ${code}，合计 ${total}。${url}`,
  },
};
