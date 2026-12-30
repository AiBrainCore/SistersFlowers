import type { Locale } from "@/i18n/config";
import type { ProductSizeId } from "./product-sizes";
import type { ContactSettings } from "./product-contact-settings";

export const contactCopy: Record<Locale, {
  title: string; orderViaZalo: string; copy: string; copied: string; manual: string; open: string;
  call: string; intro: string; product: string; sku: string; size: string; price: string; city: string;
}> = {
  en: { title: "Ask about this product", orderViaZalo: "Order via Zalo", copy: "Copy product message", copied: "Copied", manual: "Copy the message and paste it into the chat.", open: "Open chat", call: "Call us", intro: "Hello Sisters Flowers! I'd like to ask about this product.", product: "Product", sku: "SKU", size: "Size", price: "Price", city: "Studio" },
  vi: { title: "Hỏi về sản phẩm này", orderViaZalo: "Đặt qua Zalo", copy: "Sao chép tin nhắn", copied: "Đã sao chép", manual: "Sao chép tin nhắn và dán vào cuộc trò chuyện.", open: "Mở cuộc trò chuyện", call: "Gọi cho chúng tôi", intro: "Xin chào Sisters Flowers! Tôi muốn hỏi về sản phẩm này.", product: "Sản phẩm", sku: "Mã sản phẩm", size: "Kích thước", price: "Giá", city: "Studio" },
  ru: { title: "Спросить об этом товаре", orderViaZalo: "Заказать через Zalo", copy: "Скопировать сообщение", copied: "Скопировано", manual: "Скопируйте сообщение и вставьте его в чат.", open: "Открыть чат", call: "Позвонить", intro: "Здравствуйте, Sisters Flowers! Хочу спросить об этом товаре.", product: "Товар", sku: "Артикул", size: "Размер", price: "Цена", city: "Студия" },
  ko: { title: "이 상품 문의하기", orderViaZalo: "Zalo로 주문하기", copy: "메시지 복사", copied: "복사됨", manual: "메시지를 복사하여 채팅에 붙여 넣으세요.", open: "채팅 열기", call: "전화하기", intro: "안녕하세요 Sisters Flowers! 이 상품에 대해 문의합니다.", product: "상품", sku: "상품 코드", size: "크기", price: "가격", city: "스튜디오" },
  zh: { title: "咨询此商品", orderViaZalo: "通过 Zalo 下单", copy: "复制咨询消息", copied: "已复制", manual: "请复制消息并粘贴到聊天中。", open: "打开聊天", call: "致电我们", intro: "您好 Sisters Flowers！我想咨询这件商品。", product: "商品", sku: "商品编号", size: "尺寸", price: "价格", city: "工作室" },
};
export type ContactChannel = "zalo" | "messenger" | "whatsapp";
export const contactChannels: ContactChannel[] = ["zalo", "messenger", "whatsapp"];

export function productContactMessage(input: {
  locale: Locale; name: string; sku?: string; size?: string; sizeId?: ProductSizeId; price: number; url: string; city?: string;
}) {
  const c = contactCopy[input.locale];
  // A shared order message must reopen the same selected size and store.
  let productUrl = input.url;
  if (input.sizeId) {
    try {
      const url = new URL(input.url);
      url.searchParams.set("size", input.sizeId);
      productUrl = url.toString();
    } catch {
      // Keep the original URL usable if a caller supplies a relative link.
    }
  }
  return [
    c.intro, `${c.product}: ${input.name}`,
    input.sku ? `${c.sku}: ${input.sku}` : null,
    input.size ? `${c.size}: ${input.size}` : null,
    input.city ? `${c.city}: ${input.city}` : null,
    `${c.price}: ${new Intl.NumberFormat(input.locale).format(input.price)} VND`, productUrl,
  ].filter(Boolean).join("\n");
}
export function productContactLinks(studio: ContactSettings, message: string) {
  return {
    zalo: studio.zaloUrl, messenger: studio.messengerUrl,
    whatsapp: `https://wa.me/${studio.whatsappDigits}?text=${encodeURIComponent(message)}`,
    call: `tel:+${studio.phoneDigits}`,
  };
}
