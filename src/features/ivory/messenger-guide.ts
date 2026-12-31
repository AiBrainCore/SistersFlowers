import type { Locale } from "@/i18n/config";
import { markIvoryOrderUrl, serviceCopy } from "./service-hours";
import { ivoryGuide } from "./guidance";
import type { IvoryGuidancePayload } from "./types";
import { guideCopy,guideHref,type GuideStep } from "./catalog-guide";
const LOCALES = ["vi", "en", "ru", "ko", "zh"] as const;
const MENUS = ["home", "occasion", "budget", "flower"] as const;
const PREFIX = "IVORY_GUIDE_V1:";
const titles = new Set(LOCALES.flatMap(locale => MENUS.flatMap(menu => ivoryGuide(locale, menu).options.map(option => option.title))));
export function ivoryGuidePostbackText(payload: unknown): string | undefined {
  if (typeof payload !== "string" || !payload.startsWith(PREFIX)) return undefined;
  const title = payload.slice(PREFIX.length);
  return titles.has(title) ? title : undefined;
}
/** One native template: real catalog guide plus delivery/staff. Legacy signed postbacks remain valid. */
export function messengerGuideBlocks(guide: IvoryGuidancePayload, text: string, locale: Locale) {
  const home=ivoryGuide(locale);
  const start:GuideStep=guide.prompt===ivoryGuide(locale,"flower").prompt?"flower":guide.prompt===ivoryGuide(locale,"budget").prompt?"price":guide.prompt===ivoryGuide(locale,"occasion").prompt?"occasion":"type";
  const url=markIvoryOrderUrl("https://sistersflowers.vn"+guideHref(locale,{},start));
  const c=guideCopy[locale];
  const options=home.options.slice(3);
  const buttons=[
    {type:"web_url" as const,title:Array.from(c.find).slice(0,20).join(""),url,webview_height_ratio:"full" as const},
    ...options.map(({title},i)=>({type:"postback" as const,title:Array.from(i===1?c.help:title).slice(0,20).join(""),payload:PREFIX+title}))
  ];
  const welcome=start==="type"&&guide.prompt===home.prompt&&(text===guide.prompt||text===serviceCopy[locale].night);
  const prompt=welcome&&text===guide.prompt?c.welcome:text;
  const plainMessage={attachment:{type:"template",payload:{template_type:"button",text:Array.from(prompt).slice(0,640).join(""),buttons}}};
  const message=welcome?{attachment:{type:"template",payload:{template_type:"generic",image_aspect_ratio:"horizontal",elements:[{title:"Sisters Flowers · Ivory",subtitle:Array.from(prompt).slice(0,80).join(""),image_url:"https://sistersflowers.vn/brand/ivory-messenger-welcome.jpg",buttons}]}}}:plainMessage;
  return [{prompt:prompt+"\n"+url,options,message,plainMessage}];
}
