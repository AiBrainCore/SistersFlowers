import type { CardSideCopy, CardTemplateId, CardTextColor } from "@/lib/cards/types";

export type CardTemplateMeta = {
  id: CardTemplateId;
  nameEn: string;
  nameVi: string;
  blurbEn: string;
  blurbVi: string;
  /** Preview swatch accents (CSS). */
  accent: string;
  inkDefault: CardTextColor;
  leftDefault: CardSideCopy;
  rightDefault: CardSideCopy;
  leftLabelEn: string;
  leftLabelVi: string;
  rightLabelEn: string;
  rightLabelVi: string;
  /** Relative font role */
  font: "serif" | "sans";
  leftSizeMm: number;
  rightSizeMm: number;
  showBotanical: boolean;
  showModernRule: boolean;
  showClassicFlourish: boolean;
};

export const CARD_TEMPLATES: CardTemplateMeta[] = [
  {
    id: "classic",
    nameEn: "Classic",
    nameVi: "Cổ điển",
    blurbEn: "Elegant black type on paper white — greeting left, signature right.",
    blurbVi: "Chữ đen thanh lịch trên nền giấy — lời chào trái, chữ ký phải.",
    accent: "#1a1a1a",
    inkDefault: "ink",
    leftDefault: {
      text: "Su gimtadieniu",
      align: "center",
      color: "ink",
    },
    rightDefault: {
      text: "Su meile, šeima",
      align: "center",
      color: "ink",
    },
    leftLabelEn: "Greeting",
    leftLabelVi: "Lời chào",
    rightLabelEn: "Names / sign-off",
    rightLabelVi: "Tên / chữ ký",
    font: "serif",
    leftSizeMm: 14,
    rightSizeMm: 11,
    showBotanical: false,
    showModernRule: false,
    showClassicFlourish: true,
  },
  {
    id: "botanical",
    nameEn: "Botanical",
    nameVi: "Thực vật",
    blurbEn: "Soft leaf marks at the outer ends — message and name stay clear of the centre gap.",
    blurbVi: "Lá nhẹ ở hai đầu ngoài — lời nhắn và tên không chạm khoảng trống giữa.",
    accent: "#2f4a3a",
    inkDefault: "forest",
    leftDefault: {
      text: "Tau, ypatinga proga",
      align: "center",
      color: "forest",
    },
    rightDefault: {
      text: "Nuo mūsų visų",
      align: "center",
      color: "forest",
    },
    leftLabelEn: "Main message",
    leftLabelVi: "Lời nhắn chính",
    rightLabelEn: "From / name",
    rightLabelVi: "Từ / tên",
    font: "serif",
    leftSizeMm: 13,
    rightSizeMm: 11,
    showBotanical: true,
    showModernRule: false,
    showClassicFlourish: false,
  },
  {
    id: "modern",
    nameEn: "Minimal modern",
    nameVi: "Tối giản hiện đại",
    blurbEn: "Clear sans type — large word left, smaller line right. Thin rules stay on their own side.",
    blurbVi: "Chữ sans rõ — chữ lớn bên trái, dòng nhỏ bên phải. Đường kẻ mỏng chỉ trong từng nửa.",
    accent: "#c24712",
    inkDefault: "ink",
    leftDefault: {
      text: "AČIŪ",
      align: "center",
      color: "ink",
    },
    rightDefault: {
      text: "Kad esi",
      align: "center",
      color: "ink",
    },
    leftLabelEn: "Main word",
    leftLabelVi: "Chữ chính",
    rightLabelEn: "Name / date / wish",
    rightLabelVi: "Tên / ngày / lời chúc",
    font: "sans",
    leftSizeMm: 22,
    rightSizeMm: 12,
    showBotanical: false,
    showModernRule: true,
    showClassicFlourish: false,
  },
];

export function getCardTemplate(id: CardTemplateId) {
  return CARD_TEMPLATES.find((t) => t.id === id) || CARD_TEMPLATES[0]!;
}

export const CARD_COLOR_HEX: Record<CardTextColor, string> = {
  ink: "#1a1a1a",
  forest: "#2f4a3a",
  citrus: "#c24712",
};
