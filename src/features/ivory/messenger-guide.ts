import type { Locale } from "@/i18n/config";
import { ivoryGuide } from "./guidance";
import type { IvoryGuidancePayload } from "./types";

const LOCALES = ["vi", "en", "ru", "ko", "zh"] as const;
const MENUS = ["home", "occasion", "budget", "flower"] as const;
const PREFIX = "IVORY_GUIDE_V1:";
const titles = new Set(LOCALES.flatMap(locale => MENUS.flatMap(menu => ivoryGuide(locale, menu).options.map(option => option.title))));
const more: Record<Locale, string> = {
  vi: "Hoặc chọn thêm",
  en: "More options",
  ru: "Другие варианты",
  ko: "추가 선택",
  zh: "更多选择",
};

/** Accept only our own fixed menu labels from a signed postback; never arbitrary instructions. */
export function ivoryGuidePostbackText(payload: unknown): string | undefined {
  if (typeof payload !== "string" || !payload.startsWith(PREFIX)) return undefined;
  const title = payload.slice(PREFIX.length);
  return titles.has(title) ? title : undefined;
}

/** Meta button templates present three vertical actions per bubble. Split 5 into 3 + 2. */
export function messengerGuideBlocks(guide: IvoryGuidancePayload, text: string, locale: Locale) {
  const options = guide.options.filter(option => titles.has(option.title) && Array.from(option.title).length <= 20);
  const blocks = [];
  for (let i = 0; i < options.length; i += 3) {
    const group = options.slice(i, i + 3);
    const prompt = i === 0 ? text : more[locale];
    const buttons=group.map(({title}) => ({type:"postback", title, payload:PREFIX + title}));
    const plainMessage = {
        attachment: {
          type: "template",
          payload: {
            template_type: "button",
            text: Array.from(prompt).slice(0, 640).join(""),
            buttons,
          },
        },
      };
    const welcome = i===0 && guide.prompt===ivoryGuide(locale).prompt && text===guide.prompt;
    const message = welcome ? {attachment:{type:"template",payload:{template_type:"generic",image_aspect_ratio:"horizontal",elements:[{title:"Sisters Flowers · Ivory",subtitle:Array.from(prompt).slice(0,80).join(""),image_url:"https://sistersflowers.vn/brand/wordmark-citrus-square.png",buttons}]}}} : plainMessage;
    blocks.push({prompt,options:group,message,plainMessage});
  }
  return blocks;
}
