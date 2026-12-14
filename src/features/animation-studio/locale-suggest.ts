export const STUDIO_LOCALES = ["en", "vi", "ru", "ko", "zh"] as const;
export type StudioLocale = (typeof STUDIO_LOCALES)[number];

const PHRASES: Array<Record<StudioLocale, string>> = [
  {
    en: "IVORY — After Hours",
    vi: "IVORY — Sau giờ đóng cửa",
    ru: "IVORY — После закрытия",
    ko: "IVORY — 영업시간 이후",
    zh: "IVORY — 打烊之后",
  },
  {
    en: "When Sisters Flowers closes for the night, five extraordinary characters come to life. Their secret adventures are filled with comedy, friendship, mysteries and unexpected discoveries.",
    vi: "Khi cửa hàng Sisters Flowers đóng cửa vào ban đêm, năm nhân vật đặc biệt bắt đầu sống dậy. Những cuộc phiêu lưu bí mật của họ tràn đầy tiếng cười, tình bạn, bí ẩn và những khám phá bất ngờ.",
    ru: "Когда цветочный магазин Sisters Flowers закрывается на ночь, пять необычных персонажей оживают. Их тайные приключения полны юмора, дружбы, загадок и неожиданных открытий.",
    ko: "Sisters Flowers 꽃집이 밤에 문을 닫으면 다섯 명의 특별한 캐릭터가 살아 움직이기 시작합니다. 그들의 비밀스러운 모험은 웃음과 우정, 미스터리, 예상치 못한 발견으로 가득합니다.",
    zh: "当 Sisters Flowers 花店夜晚打烊后，五个与众不同的角色开始苏醒。他们的秘密冒险充满了欢笑、友谊、谜团和意想不到的发现。",
  },
];

export function suggestStudioLocales(source: StudioLocale, text: string): {
  values: Record<StudioLocale, string>;
  needsReview: boolean;
  paid: false;
} {
  const trimmed = text.trim();
  const known = PHRASES.find((phrase) => phrase[source] === trimmed);
  if (known) {
    return { values: { ...known }, needsReview: false, paid: false };
  }
  const values = {
    en: trimmed,
    vi: trimmed,
    ru: trimmed,
    ko: trimmed,
    zh: trimmed,
  };
  values[source] = trimmed;
  return { values, needsReview: trimmed.length > 0, paid: false };
}
