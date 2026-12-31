import { notFound } from "next/navigation";
import { HomeHeroSlide } from "@/components/homepage-hero-slide";
import { isLocale, localeHtmlLang } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/admin-auth";
import { getAdminT } from "@/lib/admin-locale";
import { CITY_LOCALE_NAMES } from "@/lib/city-display";
import { readHomeHeroSettings } from "@/lib/homepage-hero-settings";
import { isHomeHeroTemplate } from "@/lib/homepage-hero-validation";
import styles from "../hero-admin.module.css";

export default async function HomeHeroPreview({
  searchParams,
}: { searchParams: Promise<{ id?: string; template?: string; locale?: string }> }) {
  await requireStaff({ pathname: "/admin/homepage-hero/preview" });
  const [query, { locale: adminLocale, t }, settings] = await Promise.all([
    searchParams, getAdminT(), readHomeHeroSettings().catch(() => null),
  ]);
  if (!settings) return <p role="alert" className="admin-banner-err">{t.homeHero.loadFailed}</p>;
  const campaign = settings.campaigns.find(({ id }) => id === query.id);
  if (!campaign) notFound();

  const locale = typeof query.locale === "string" && isLocale(query.locale) ? query.locale : adminLocale;
  const template = typeof query.template === "string" && isHomeHeroTemplate(query.template)
    ? query.template : settings.template;
  const city = campaign.city === "all" ? "danang" : campaign.city;
  const { hero } = getDictionary(locale, CITY_LOCALE_NAMES[city]?.[locale]);

  return <main className={styles.previewPage} lang={localeHtmlLang[locale]}>
    <div className="mx-auto max-w-[75rem] px-4 pt-1.5 sm:px-5 sm:pt-2">
      <h1 className="mb-2 text-sm font-semibold">
        {hero.titleBefore}<em>{hero.titleAccent}</em>{hero.titleAfter}
      </h1>
      <HomeHeroSlide template={template} primary
        cityLine={hero.subtitle}
        slide={{
          id: campaign.id,
          desktopImage: campaign.desktopImage,
          mobileImage: campaign.mobileImage || undefined,
          href: `/${locale}${campaign.href}`,
          copy: campaign.copy[locale],
        }}
      />
    </div>
  </main>;
}
