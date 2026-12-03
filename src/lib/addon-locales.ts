import type { Locale } from "@/i18n/config";
import { pickLocaleText, type LocaleText } from "@/lib/locale-text";

type AddonCopy = {
  name: LocaleText;
  description: LocaleText;
  partnerName?: LocaleText;
};

/**
 * Addon table is still EN/VI only. Storefront RU/KO/ZH labels live here so
 * product extras / partner treats match the active locale.
 */
export const ADDON_LOCALE_COPY: Record<string, AddonCopy> = {
  "handwritten-card": {
    name: {
      en: "Handwritten card",
      vi: "Thiệp viết tay",
      ru: "Открытка от руки",
      ko: "손글씨 카드",
      zh: "手写贺卡",
    },
    description: {
      en: "A few warm words tucked with the flowers",
      vi: "Vài lời ấm áp gửi kèm bó hoa",
      ru: "Несколько тёплых слов к букету",
      ko: "꽃과 함께 전하는 따뜻한 한 줄",
      zh: "几句暖心话，随花送上",
    },
  },
  "mini-teddy": {
    name: {
      en: "Mini teddy",
      vi: "Gấu bông mini",
      ru: "Мини-мишка",
      ko: "미니 테디",
      zh: "迷你泰迪熊",
    },
    description: {
      en: "A soft little companion beside the wrap",
      vi: "Người bạn nhỏ mềm mại bên bó hoa",
      ru: "Мягкий маленький компаньон рядом с букетом",
      ko: "꽃다발 옆의 포근한 친구",
      zh: "花束旁的柔软小伙伴",
    },
  },
  "chocolate-box": {
    name: {
      en: "Chocolate box",
      vi: "Hộp chocolate",
      ru: "Коробка шоколада",
      ko: "초콜릿 박스",
      zh: "巧克力礼盒",
    },
    description: {
      en: "A sweet bite to enjoy with the flowers",
      vi: "Chút ngọt ngào bên cạnh hoa",
      ru: "Сладкое дополнение к цветам",
      ko: "꽃과 함께 즐기는 달콤한 한 입",
      zh: "与鲜花同享的甜蜜一口",
    },
  },
  "spa-massage-dalat": {
    name: {
      en: "Spa treat",
      vi: "Trải nghiệm spa",
      ru: "Спа-сертификат",
      ko: "스파 트리트",
      zh: "水疗体验",
    },
    description: {
      en: "A relaxing spa moment near our studio",
      vi: "Khoảnh khắc thư giãn tại spa gần studio",
      ru: "Расслабляющий спа рядом со студией",
      ko: "스튜디오 근처에서의 편안한 스파",
      zh: "工作室附近的放松水疗",
    },
    partnerName: {
      en: "Local spa",
      vi: "Spa địa phương",
      ru: "Местный спа",
      ko: "현지 스파",
      zh: "当地水疗",
    },
  },
  "hotel-night-upgrade": {
    name: {
      en: "Hotel treat",
      vi: "Trải nghiệm khách sạn",
      ru: "Отельный сертификат",
      ko: "호텔 트리트",
      zh: "酒店体验",
    },
    description: {
      en: "A hotel credit for a nicer stay near the flowers",
      vi: "Tín dụng khách sạn cho kỳ nghỉ dễ chịu hơn",
      ru: "Кредит на отель рядом с цветами",
      ko: "꽃 근처에서 더 좋은 숙박을 위한 호텔 크레딧",
      zh: "鲜花附近更舒适住宿的酒店额度",
    },
    partnerName: {
      en: "Local hotel",
      vi: "Khách sạn địa phương",
      ru: "Местный отель",
      ko: "현지 호텔",
      zh: "当地酒店",
    },
  },
  "car-rental-day": {
    name: {
      en: "Car & taxi treat",
      vi: "Trải nghiệm xe / taxi",
      ru: "Авто / такси сертификат",
      ko: "차량·택시 트리트",
      zh: "用车 / 出租车体验",
    },
    description: {
      en: "Credit for a comfortable ride around town",
      vi: "Tín dụng cho chuyến đi êm ái quanh phố",
      ru: "Кредит на комфортную поездку по городу",
      ko: "시내를 편안하게 다니는 차량 크레딧",
      zh: "市区舒适出行额度",
    },
    partnerName: {
      en: "Local driver",
      vi: "Tài xế địa phương",
      ru: "Местный водитель",
      ko: "현지 드라이버",
      zh: "当地司机",
    },
  },
};

export function addonDisplayName(
  addon: { slug: string; nameEn: string; nameVi: string },
  locale: Locale,
): string {
  const mapped = ADDON_LOCALE_COPY[addon.slug]?.name;
  if (mapped) return pickLocaleText(mapped, locale);
  return pickLocaleText({ en: addon.nameEn, vi: addon.nameVi }, locale);
}

export function addonDisplayDescription(
  addon: { slug: string; descriptionEn: string; descriptionVi: string },
  locale: Locale,
): string {
  const mapped = ADDON_LOCALE_COPY[addon.slug]?.description;
  if (mapped) return pickLocaleText(mapped, locale);
  return pickLocaleText(
    { en: addon.descriptionEn, vi: addon.descriptionVi },
    locale,
  );
}

export function addonDisplayPartnerName(
  addon: { slug: string; partnerName: string },
  locale: Locale,
): string {
  const mapped = ADDON_LOCALE_COPY[addon.slug]?.partnerName;
  if (mapped) return pickLocaleText(mapped, locale);
  return addon.partnerName || "";
}
