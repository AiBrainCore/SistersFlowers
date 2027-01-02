import { isLocale, type Locale } from "@/i18n/config";
import { foldIvoryText } from "./intent";

export type IvoryLanguageDecision = {
  locale: Locale;
  clear: boolean;
};

const VI_MARKS =
  /[ăâêôơưđáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵĂÂÊÔƠƯĐÁÀẢÃẠÉÈẺẼẸÍÌỈĨỊÓÒỎÕỌÚÙỦŨỤÝỲỶỸỴ]/;

const VI_PHRASES = [
  "xin chao",
  "chao ban",
  "chao chi",
  "chao em",
  "minh can",
  "minh muon",
  "dat hoa",
  "alo shop",
  "cho minh",
  "bo hoa",
  "gio hoa",
  "mau do",
  "hoa hong",
  "phi giao",
  "da nang",
  "da lat",
  "cam on",
  "khong a",
  "duoc khong",
];

const VI_WORDS = [
  "xin",
  "chao",
  "minh",
  "khong",
  "duoc",
  "muon",
  "nhe",
  "giup",
  "giao",
  "hoa",
  "bo",
  "gio",
];

const EN_PHRASES = [
  "i need",
  "i want",
  "do you",
  "can i",
  "how much",
  "delivery fee",
  "thank you",
  "good morning",
];

const EN_WORDS = [
  "hello",
  "please",
  "need",
  "want",
  "basket",
  "bouquet",
  "delivery",
  "about",
  "around",
  "under",
  "flowers",
  "flower",
  "price",
  "budget",
  "red",
  "white",
  "pink",
  "yellow",
  "roses",
  "rose",
  "lily",
  "lilies",
  "tulips",
  "orchids",
  "sunflowers",
  "like",
  "would",
  "the",
  "for",
  "you",
];

const RU_WORDS = ["привет", "букет", "доставк", "пожалуйста", "нужен", "нужна", "сколько"];
const KO_WORDS = ["안녕", "꽃다발", "배송", "주세요", "필요"];
const ZH_WORDS = ["你好", "您好", "花束", "配送", "谢谢", "需要"];

function countScript(text: string, pattern: RegExp) {
  return (text.match(pattern) || []).length;
}

function hasPhrase(folded: string, phrases: string[]) {
  return phrases.some((phrase) => folded.includes(phrase));
}

function wordHits(folded: string, words: string[]) {
  const tokens = new Set(folded.split(/[^a-z0-9]+/).filter(Boolean));
  return words.filter((word) => tokens.has(word)).length;
}

function onlySkuOrNumber(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (/^SF-[A-Z0-9-]{2,40}$/i.test(trimmed)) return true;
  if (/^[\d\s.,kK₫đvndVND+-]+$/.test(trimmed)) return true;
  return false;
}

function previousLocale(value: string | null | undefined): Locale {
  return value && isLocale(value) ? value : "vi";
}

/**
 * Detect the speaker language from one message.
 * Short, numeric, or SKU-only text stays on the previous clear locale.
 */
export function detectIvoryLanguage(
  text: string,
  previous?: string | null,
): IvoryLanguageDecision {
  const fallback = previousLocale(previous);
  const raw = text.trim();
  if (!raw || onlySkuOrNumber(raw)) return { locale: fallback, clear: false };

  const hangul = countScript(raw, /[\uac00-\ud7af]/g);
  const cyrillic = countScript(raw, /[\u0400-\u04ff]/g);
  const han = countScript(raw, /[\u4e00-\u9fff]/g);
  if (hangul >= 1 && hangul >= han && hangul >= cyrillic) {
    return { locale: "ko", clear: true };
  }
  if (cyrillic >= 2 || (cyrillic >= 1 && RU_WORDS.some((word) => raw.toLowerCase().includes(word)))) {
    return { locale: "ru", clear: true };
  }
  if (han >= 1 && han >= hangul) {
    return { locale: "zh", clear: true };
  }
  if (VI_MARKS.test(raw)) return { locale: "vi", clear: true };

  const folded = foldIvoryText(raw);
  // A clear single-word greeting is enough, while a bare budget or SKU keeps the previous language.
  if (/^(hello|hi|hey|white|pink|yellow|roses|lilies|sunflowers|orchids)[!?.]*$/.test(folded)) return { locale: "en", clear: true };
  if (/^(chao|xin chao)[!?.]*$/.test(folded)) return { locale: "vi", clear: true };
  const words = folded.split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length <= 1 && folded.length <= 4) {
    return { locale: fallback, clear: false };
  }

  const viScore =
    (hasPhrase(folded, VI_PHRASES) ? 3 : 0) + wordHits(folded, VI_WORDS);
  const enScore =
    (hasPhrase(folded, EN_PHRASES) ? 3 : 0) + wordHits(folded, EN_WORDS);
  const ruScore = RU_WORDS.some((word) => raw.toLowerCase().includes(word)) ? 2 : 0;
  const koScore = KO_WORDS.some((word) => raw.includes(word)) ? 2 : 0;
  const zhScore = ZH_WORDS.some((word) => raw.includes(word)) ? 2 : 0;

  const ranked: Array<[Locale, number]> = [
    ["vi", viScore],
    ["en", enScore],
    ["ru", ruScore],
    ["ko", koScore],
    ["zh", zhScore],
  ];
  ranked.sort((a, b) => b[1] - a[1]);
  const [winner, score] = ranked[0]!;
  const runnerUp = ranked[1]?.[1] ?? 0;
  if (score >= 2 && score >= runnerUp + 1) {
    return { locale: winner, clear: true };
  }
  if (score >= 3 && score > runnerUp) {
    return { locale: winner, clear: true };
  }
  return { locale: fallback, clear: false };
}
