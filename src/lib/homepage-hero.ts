import type { Locale } from "@/i18n/config";

export const HOME_HERO_TEMPLATES = ["editorial", "campaign", "minimal"] as const;
export type HomeHeroTemplate = (typeof HOME_HERO_TEMPLATES)[number];
export type HomeHeroCopy = { kicker: string; title: string; body: string; cta: string; imageAlt: string };
export type HomeHeroCampaign = {
  id: string;
  name: string;
  desktopImage: string;
  mobileImage: string;
  href: string;
  city: "all" | "danang" | "dalat";
  active: boolean;
  startsAt: string;
  endsAt: string;
  position: number;
  copy: Record<Locale, HomeHeroCopy>;
};
export type HomeHeroSettings = {
  template: HomeHeroTemplate;
  autoplay: boolean;
  christmasEnabled: boolean;
  campaigns: HomeHeroCampaign[];
};
export type HomeHeroSlideData = {
  id: string;
  desktopImage: string;
  mobileImage?: string;
  href: string;
  imageHref?: string;
  copy: HomeHeroCopy;
  collection?: boolean;
};

export const DEFAULT_HOME_HERO_SETTINGS: HomeHeroSettings = {
  template: "editorial",
  autoplay: false,
  christmasEnabled: true,
  campaigns: [],
};
export const CHRISTMAS_HERO_PATH = "/shop/decorated-christmas-tree";
export const CHRISTMAS_HERO_IMAGE = "/catalog/christmas-trees/01.webp";

/** Dates are persisted as instants. Start is inclusive; end is exclusive. */
export function activeHomeHeroCampaigns(campaigns: HomeHeroCampaign[], city: string, now: Date) {
  const time = now.getTime();
  return campaigns.filter((campaign) => {
    const start = campaign.startsAt ? Date.parse(campaign.startsAt) : -Infinity;
    const end = campaign.endsAt ? Date.parse(campaign.endsAt) : Infinity;
    return campaign.active && (campaign.city === "all" || campaign.city === city) &&
      start <= time && time < end;
  }).sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

/** Built-in seasonal creative; Christmas can also be replaced with a dated custom campaign. */
export function isChristmasHeroSeason(now: Date) {
  const vietnam = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vietnam.getUTCMonth() === 11 || (vietnam.getUTCMonth() === 0 && vietnam.getUTCDate() <= 6);
}

export function resolveHomeHeroSlides({
  settings,
  city,
  locale,
  now,
  collection,
  christmasCopy,
}: {
  settings: HomeHeroSettings;
  city: string;
  locale: Locale;
  now: Date;
  collection: HomeHeroSlideData[];
  christmasCopy: HomeHeroCopy;
}): HomeHeroSlideData[] {
  const campaigns = activeHomeHeroCampaigns(settings.campaigns, city, now).map((campaign) => ({
    id: `campaign:${campaign.id}`,
    desktopImage: campaign.desktopImage,
    mobileImage: campaign.mobileImage || undefined,
    href: `/${locale}${campaign.href}`,
    copy: campaign.copy[locale],
  }));
  const showChristmas = settings.christmasEnabled && isChristmasHeroSeason(now) &&
    !campaigns.some((slide) => slide.href.split(/[?#]/, 1)[0]?.replace(/\/$/, "") === `/${locale}${CHRISTMAS_HERO_PATH}`);
  const seasonal: HomeHeroSlideData[] = showChristmas ? [{
    id: "seasonal:christmas",
    desktopImage: CHRISTMAS_HERO_IMAGE,
    href: `/${locale}${CHRISTMAS_HERO_PATH}`,
    copy: christmasCopy,
  }] : [];

  if (campaigns.length) return [...campaigns, ...seasonal, ...collection];
  return [...collection.slice(0, 1), ...seasonal, ...collection.slice(1)];
}
