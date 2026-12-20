import type { Locale } from "@/i18n/config";
export const settingsCopy: Record<Locale, { title: string; phone: string; save: string; invalid: string; saved: string; link: string }> = {
  en: { title: "Product contact settings", phone: "Phone", save: "Save", invalid: "Invalid link or phone number.", saved: "Settings saved.", link: "Contact settings" },
  vi: { title: "Cài đặt liên hệ sản phẩm", phone: "Điện thoại", save: "Lưu", invalid: "Liên kết hoặc số điện thoại không hợp lệ.", saved: "Đã lưu cài đặt.", link: "Cài đặt liên hệ" },
  ru: { title: "Контакты для товаров", phone: "Телефон", save: "Сохранить", invalid: "Некорректная ссылка или номер.", saved: "Настройки сохранены.", link: "Настройки контактов" },
  ko: { title: "상품 연락처 설정", phone: "전화", save: "저장", invalid: "링크 또는 전화번호가 잘못되었습니다.", saved: "설정이 저장되었습니다.", link: "연락처 설정" },
  zh: { title: "商品联系设置", phone: "电话", save: "保存", invalid: "链接或电话号码无效。", saved: "设置已保存。", link: "联系设置" },
};
