import type { IvoryIntent } from "./types";

const HANDOFF = [
  "nhan vien",
  "studio",
  "nguoi that",
  "tu van",
  "staff",
  "person",
  "human",
  "agent",
  "operator",
  "сотрудник",
  "человек",
  "оператор",
  "직원",
  "상담",
  "사람",
  "人工",
  "店员",
  "客服",
];

const DELIVERY = [
  "giao",
  "phi ship",
  "van chuyen",
  "delivery",
  "shipping",
  "deliver",
  "достав",
  "배달",
  "배송",
  "配送",
  "运费",
  "送货",
];

const CATALOG = [
  "hoa",
  "bo hoa",
  "ngan sach",
  "gia",
  "bouquet",
  "flower",
  "budget",
  "price",
  "rose",
  "букет",
  "цвет",
  "бюджет",
  "цен",
  "꽃",
  "꽃다발",
  "예산",
  "가격",
  "花",
  "花束",
  "预算",
  "价格",
];

const GREETING = [
  "xin chao",
  "chao",
  "hello",
  "hi",
  "hey",
  "привет",
  "здравствуй",
  "안녕",
  "你好",
  "您好",
];

export function foldIvoryText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

function hasAny(text: string, needles: string[]) {
  const folded = foldIvoryText(text);
  const plain = text.toLowerCase();
  return needles.some((needle) => plain.includes(needle) || folded.includes(needle));
}

export type IvoryBudgetMode = "about" | "max";

const ABOUT_BUDGET = [
  "about",
  "around",
  "approx",
  "approximately",
  "khoang",
  "tam",
  "около",
  "примерно",
  "정도",
  "大约",
  "左右",
];

const MAX_BUDGET = [
  "under",
  "below",
  "max",
  "maximum",
  "up to",
  "less than",
  "duoi",
  "toi da",
  "khong qua",
  "до",
  "максимум",
  "이하",
  "不超过",
  "以下",
  "最多",
];

/** Pull a VND budget from free text. 300k and 300.000 both become 300000. */
export function parseIvoryBudget(text: string): number | undefined {
  return parseIvoryBudgetRequest(text)?.amount;
}

export function parseIvoryBudgetRequest(
  text: string,
): { amount: number; mode: IvoryBudgetMode } | undefined {
  const folded = foldIvoryText(text).replace(/,/g, "");
  const match = folded.match(/(\d+(?:\.\d+)?)(\s*)(k|nghin|ngan|trieu)?/);
  if (!match) return undefined;
  const raw = match[1] || "";
  const unit = match[3] || "";
  let amount = 0;
  if (raw.includes(".") && raw.split(".")[1]?.length === 3) {
    amount = Number(raw.replace(/\./g, ""));
  } else {
    amount = Number(raw);
  }
  if (!Number.isFinite(amount) || amount <= 0) return undefined;
  if (unit === "k" || unit === "nghin" || unit === "ngan") amount *= 1000;
  if (unit === "trieu") amount *= 1_000_000;
  if (amount < 1000 && !unit) amount *= 1000;
  if (amount < 50_000 || amount > 20_000_000) return undefined;
  const mode: IvoryBudgetMode = MAX_BUDGET.some((cue) => folded.includes(cue))
    ? "max"
    : ABOUT_BUDGET.some((cue) => folded.includes(cue))
      ? "about"
      : "max";
  return { amount: Math.round(amount), mode };
}

export function detectIvoryIntent(text: string): IvoryIntent {
  const folded = foldIvoryText(text);
  if (!folded) return "unknown";
  // “Pickup at the studio” is a fulfillment preference, not a request to hand off.
  const studioPickup = /\b(?:pickup|pick up|collect|nhan tai|lay tai|den lay)\b/.test(folded);
  if (hasAny(text, HANDOFF) && !(studioPickup && !hasAny(text, HANDOFF.filter(word=>word!=="studio")))) return "handoff";
  if (hasAny(text, DELIVERY)) return "delivery";
  if (
    parseIvoryBudget(text) ||
    /\bSF-[A-Z0-9-]{2,40}\b/i.test(text) ||
    hasAny(text, CATALOG) ||
    hasAny(text, [
      "hong",
      "hồng",
      "lily",
      "tulip",
      "birthday",
      "sinh nhat",
      "pink",
      "red",
      "white",
    ])
  ) {
    return "catalog";
  }
  if (folded.length <= 24 && hasAny(text, GREETING)) return "greeting";
  return "unknown";
}

export function ivorySearchQuery(text: string) {
  const folded = foldIvoryText(text);
  const stop = new Set([
    ...HANDOFF,
    ...DELIVERY,
    ...CATALOG,
    ...GREETING,
    "cho",
    "minh",
    "ban",
    "toi",
    "muon",
    "can",
    "khoang",
    "about",
    "around",
    "please",
    "want",
    "need",
    "the",
    "a",
    "and",
    "goi",
    "y",
  ]);
  return folded
    .split(" ")
    .filter((word) => word.length > 2 && !stop.has(word) && !/^\d/.test(word))
    .slice(0, 6)
    .join(" ");
}
