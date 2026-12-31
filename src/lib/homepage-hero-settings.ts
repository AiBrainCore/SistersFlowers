import { prisma } from "@/lib/db";
import {
  DEFAULT_HOME_HERO_SETTINGS,
  type HomeHeroCampaign,
  type HomeHeroSettings,
} from "@/lib/homepage-hero";
import {
  homeHeroCtaPath,
  isHomeHeroCity,
  isHomeHeroTemplate,
  parseHomeHeroCopy,
} from "@/lib/homepage-hero-validation";

export const HOME_HERO_SETTING_ID = "site";

/** Admin reads surface a failed query rather than showing editable, unsaved defaults. */
export async function readHomeHeroSettings(selection?: { city: string; now: Date }): Promise<HomeHeroSettings> {
  const [setting, rows] = await Promise.all([
    prisma.homeHeroSetting.findUnique({ where: { id: HOME_HERO_SETTING_ID } }),
    prisma.homeHeroCampaign.findMany({
      where: selection ? {
        active: true,
        city: { in: ["all", selection.city] },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: selection.now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: selection.now } }] },
        ],
      } : undefined,
      orderBy: [{ position: "asc" }, { id: "asc" }],
    }),
  ]);
  const campaigns: HomeHeroCampaign[] = [];
  for (const row of rows) {
    const localized = parseHomeHeroCopy(row.copy);
    const href = homeHeroCtaPath(row.href);
    if (!isHomeHeroCity(row.city) || !href || !row.desktopImage || "issue" in localized) continue;
    campaigns.push({
      ...row,
      href,
      city: row.city,
      copy: localized.copy,
      startsAt: row.startsAt?.toISOString() ?? "",
      endsAt: row.endsAt?.toISOString() ?? "",
    });
  }
  const defaults = DEFAULT_HOME_HERO_SETTINGS;
  return {
    template: setting && isHomeHeroTemplate(setting.template) ? setting.template : defaults.template,
    autoplay: setting?.autoplay ?? defaults.autoplay,
    christmasEnabled: setting?.christmasEnabled ?? defaults.christmasEnabled,
    campaigns,
  };
}

/** Storefront-safe read, including before migration or during a database outage. */
export async function getHomeHeroSettings(city: string, now: Date): Promise<HomeHeroSettings> {
  try {
    return await readHomeHeroSettings({ city, now });
  } catch {
    return { ...DEFAULT_HOME_HERO_SETTINGS, campaigns: [] };
  }
}
