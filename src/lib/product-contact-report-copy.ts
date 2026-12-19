import type { Locale } from "@/i18n/config";
export const contactReportCopy: Record<Locale, { title: string; note: string; product: string; city: string; channel: string; count: string }> = {
  en: { title: "Product contact clicks · last 30 days", note: "Clicks are approximate and do not confirm messages or sales.", product: "Product", city: "City", channel: "Channel", count: "Clicks" },
  vi: { title: "Lượt liên hệ sản phẩm · 30 ngày qua", note: "Lượt nhấp chỉ mang tính ước tính, không xác nhận tin nhắn hay doanh số.", product: "Sản phẩm", city: "Thành phố", channel: "Kênh", count: "Lượt nhấp" },
  ru: { title: "Клики по контактам товара · 30 дней", note: "Клики приблизительны и не подтверждают сообщения или продажи.", product: "Товар", city: "Город", channel: "Канал", count: "Клики" },
  ko: { title: "상품 문의 클릭 · 최근 30일", note: "클릭 수는 추정치이며 메시지나 판매를 확인하지 않습니다.", product: "상품", city: "도시", channel: "채널", count: "클릭" },
  zh: { title: "商品联系点击 · 最近30天", note: "点击数为估算值，无法确认消息或销售。", product: "商品", city: "城市", channel: "渠道", count: "点击" },
};
