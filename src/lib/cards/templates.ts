import type { CardSideCopy, CardTemplateId, CardTextColor } from "@/lib/cards/types";

export type CardTemplateMeta = {
  id: CardTemplateId;
  nameEn: string;
  nameVi: string;
  blurbEn: string;
  blurbVi: string;
  /** Admin thumbnail (optional). */
  thumbSrc?: string;
  /** Preview swatch accents (CSS). */
  accent: string;
  inkDefault: CardTextColor;
  leftDefault: CardSideCopy;
  rightDefault: CardSideCopy;
  leftLabelEn: string;
  leftLabelVi: string;
  rightLabelEn: string;
  rightLabelVi: string;
  font: "serif" | "sans";
  leftSizeMm: number;
  rightSizeMm: number;
  taglineSizeMm: number;
  /** Studio-style double red cartouche around each half. */
  showOrnateFrame: boolean;
  showBotanical: boolean;
  showModernRule: boolean;
};

/**
 * Templates mirror what the studio already prints (Canva-style ornate red frame),
 * plus lighter botanical / modern variants.
 *
 * CRITICAL two-pass rule: each half gets its **own closed frame**. Never draw a
 * continuous border, ornament, or text across the centre gap — that strip stays
 * paper-coloured so imperfect feed alignment does not show a broken join.
 */
export const CARD_TEMPLATES: CardTemplateMeta[] = [
  {
    id: "ornate",
    nameEn: "Ornate red",
    nameVi: "Đỏ trang trí",
    blurbEn:
      "Studio favourite: bright red double cartouche, bold caps message, smaller italic tagline — one frame per half.",
    blurbVi:
      "Mẫu tiệm: khung đỏ kép trang trí, chữ in đậm, dòng phụ nghiêng nhỏ — mỗi nửa một khung riêng.",
    thumbSrc: "/cards/templates/ornate-ref.png",
    accent: "#d01b24",
    inkDefault: "crimson",
    leftDefault: {
      text: "NHÀ CỐM CHÚC CÁC DÌ YÊU\nKHAI TRƯƠNG HỒNG PHÁT 8386",
      tagline: "- FROM NGHE AN WITH LOVE -",
      align: "center",
      color: "crimson",
    },
    rightDefault: {
      text: "SISTERS FLOWERS\nCHÚC MỪNG",
      tagline: "- WITH LOVE -",
      align: "center",
      color: "crimson",
    },
    leftLabelEn: "Main lines (left)",
    leftLabelVi: "Dòng chính (trái)",
    rightLabelEn: "Main lines (right)",
    rightLabelVi: "Dòng chính (phải)",
    font: "sans",
    leftSizeMm: 11,
    rightSizeMm: 11,
    taglineSizeMm: 5.5,
    showOrnateFrame: true,
    showBotanical: false,
    showModernRule: false,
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
      text: "CHÚC MỪNG\nNGÀY ĐẶC BIỆT",
      tagline: "- SISTERS FLOWERS -",
      align: "center",
      color: "forest",
    },
    rightDefault: {
      text: "VỚI YÊU THƯƠNG",
      tagline: "",
      align: "center",
      color: "forest",
    },
    leftLabelEn: "Main message",
    leftLabelVi: "Lời nhắn chính",
    rightLabelEn: "From / name",
    rightLabelVi: "Từ / tên",
    font: "serif",
    leftSizeMm: 12,
    rightSizeMm: 11,
    taglineSizeMm: 5,
    showOrnateFrame: false,
    showBotanical: true,
    showModernRule: false,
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
      text: "CẢM ƠN",
      tagline: "",
      align: "center",
      color: "ink",
    },
    rightDefault: {
      text: "VÌ BẠN",
      tagline: "",
      align: "center",
      color: "ink",
    },
    leftLabelEn: "Main word",
    leftLabelVi: "Chữ chính",
    rightLabelEn: "Name / date / wish",
    rightLabelVi: "Tên / ngày / lời chúc",
    font: "sans",
    leftSizeMm: 20,
    rightSizeMm: 12,
    taglineSizeMm: 5,
    showOrnateFrame: false,
    showBotanical: false,
    showModernRule: true,
  },
];

export function getCardTemplate(id: CardTemplateId) {
  return CARD_TEMPLATES.find((t) => t.id === id) || CARD_TEMPLATES[0]!;
}

export const CARD_COLOR_HEX: Record<CardTextColor, string> = {
  ink: "#1a1a1a",
  forest: "#2f4a3a",
  crimson: "#d01b24",
};
