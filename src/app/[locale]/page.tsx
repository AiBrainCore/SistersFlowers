import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import { listShopCatalogPage } from "@/lib/products";
import { listActiveCategories } from "@/lib/categories";
import { prisma } from "@/lib/db";
import {
  getVisitorVotesMap,
  readVisitorKey,
} from "@/lib/product-votes";
import { ProductCard } from "@/components/product-card";
import { withActivePromotions } from "@/lib/attach-promotions";
import { Reveal } from "@/components/reveal";
import { CitySwitcher } from "@/components/city-switcher";
import { HomeHeroCarousel } from "@/components/homepage-hero-carousel";
import { HomeHeroSlide } from "@/components/homepage-hero-slide";
import { ShopByOccasion } from "@/components/shop-by-occasion";
import { StudiosSection } from "@/components/studios-section";
import { HomeReviews } from "@/components/home-reviews";
import { HomeServiceBenefits } from "@/components/launch-promises";
import {
  buildPageMetadata,
  buildProductMetaDescription,
  homepageProductListJsonLd,
  organizationJsonLd,
} from "@/lib/seo";
import { averageFromSums } from "@/lib/product-votes";
import { HERO_BOUQUETS } from "@/lib/hero-bouquets";
import { resolveHomeHeroSlides, type HomeHeroSlideData } from "@/lib/homepage-hero";
import { getHomeHeroSettings } from "@/lib/homepage-hero-settings";
import { holidayDictionaries } from "@/i18n/holidays";
import { bannerHolidays, citySafeText, holidayCity } from "@/lib/holidays";
import { holidayFiller, holidayHeroSlides, loadHolidayViews } from "@/lib/holiday-storefront";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { pickLocaleText } from "@/lib/locale-text";

const studioImage = "/home/culture-vietnam.jpg";
const personalImage = "/home/personal-custom.jpg";

const FEATURED_IMAGE_SIZES =
  "(min-width: 1152px) 266px, (min-width: 1024px) calc((100vw - 88px) / 4), (min-width: 768px) calc((100vw - 72px) / 3), (min-width: 640px) calc((100vw - 56px) / 2), calc((100vw - 44px) / 2)";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.home.seoTitle,
    description: t.home.seoDescription,
    pathWithoutLocale: "",
  });
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t, activeCity } = await getStorefrontDictionary(locale);

  const now = new Date();
  const city = holidayCity(activeCity.slug);
  const heroSlugs = HERO_BOUQUETS.map((entry) => entry.slug);
  const [catalog, categories, heroPublished, heroSettings, holidayViews] = await Promise.all([
    listShopCatalogPage({
      cityId: activeCity.id,
      citySlug: activeCity.slug,
      page: 1,
    }),
    listActiveCategories(),
    prisma.product.findMany({
      where: { published: true, slug: { in: [...heroSlugs] } },
      select: {
        slug: true, nameVi: true, nameEn: true, nameRu: true, nameKo: true, nameZh: true,
        imageAltVi: true, imageAltEn: true, imageAltRu: true, imageAltKo: true, imageAltZh: true,
      },
    }),
    getHomeHeroSettings(activeCity.slug, now),
    loadHolidayViews(bannerHolidays(now), { locale, city, cityId: activeCity.id, now }).catch((error) => {
      console.error("homepage: holiday banners failed", error);
      return [];
    }),
  ]);

  const featured = await withActivePromotions(
    catalog.items.slice(0, 8),
    activeCity.slug,
  );
  const visitorKey = await readVisitorKey();
  const voteByProduct = await getVisitorVotesMap(
    featured.map((p) => p.id).filter(Boolean) as string[],
    visitorKey,
  );
  const publishedBySlug = new Map(heroPublished.map((row) => [row.slug, row]));
  const ui = holidayDictionaries[locale].ui;
  const fill = holidayFiller(locale, city);
  const holidays = holidayHeroSlides(holidayViews);
  const evergreen = [
    { href: `/${locale}/shop`, kicker: fill(ui.homeKicker), title: fill(ui.homeTitle), body: ui.homeBody, cta: t.hero.shop },
    { href: `/${locale}/shop?category=birthday`, kicker: ui.birthdayKicker, title: fill(ui.birthdayTitle), body: ui.birthdayBody, cta: ui.birthdayCta },
    { href: `/${locale}/custom`, kicker: ui.customKicker, title: fill(ui.customTitle), body: ui.customBody, cta: ui.customCta },
  ];
  const collection: HomeHeroSlideData[] = HERO_BOUQUETS
    .slice(0, holidays.length >= 3 ? 1 : HERO_BOUQUETS.length)
    .map((entry, i) => {
      const product = publishedBySlug.get(entry.slug);
      const suffix = ({ en: "En", vi: "Vi", ru: "Ru", ko: "Ko", zh: "Zh" } as const)[locale];
      const imageAlt = product
        ? citySafeText(product[`imageAlt${suffix}`], city, product[`name${suffix}`] || t.hero.imageAlt)
        : t.hero.imageAlt;
      const { href, ...copy } = evergreen[i]!;
      return {
        id: entry.slug,
        desktopImage: entry.image,
        href,
        imageHref: product ? `/${locale}/shop/${entry.slug}` : undefined,
        copy: { ...copy, imageAlt },
        collection: true,
      };
    });
  const slides = resolveHomeHeroSlides({
    settings: heroSettings, city: activeCity.slug, locale, now, collection, holidays,
    christmasCopy: { ...t.home.christmasBanner, kicker: fill(ui.seasonalKicker) },
  });

  const orgLd = organizationJsonLd(locale);
  const listLd = homepageProductListJsonLd(
    locale,
    featured.map((product) => {
      const name = pickLocaleText(product.names, locale);
      // GSC "Missing field description" — many catalog rows have empty blurb;
      // fall back like PDP meta (seo → blurb → story → name).
      const description =
        buildProductMetaDescription({
          name,
          seoDescription: pickLocaleText(product.seoDescription, locale),
          blurb: pickLocaleText(product.blurb, locale),
          story: pickLocaleText(product.story, locale),
        }) || name;
      return {
        name,
        description,
        image: product.image,
        price: product.price,
        sku: product.sku,
        slug: product.slug,
        ratingAverage: averageFromSums(
          product.ratingSum ?? 0,
          product.ratingCount ?? 0,
        ),
        ratingCount: product.ratingCount ?? 0,
      };
    }),
  );

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd) }}
      />
      <div className="mx-auto max-w-[75rem] px-4 pt-1.5 sm:px-5 sm:pt-2">
        <div className="mb-1.5 sm:mb-2">
          <CitySwitcher locale={locale} labels={t.location} variant="editorial" />
        </div>
        <HomeHeroCarousel
          key={`${locale}:${activeCity.slug}:${heroSettings.template}:${slides.map((slide) => slide.id).join(",")}`}
          autoplay={heroSettings.autoplay}
          labels={t.home.heroCarousel}
          slides={slides.map((slide, i) => ({
            id: slide.id,
            node: (
              <HomeHeroSlide template={heroSettings.template} slide={slide} primary={i === 0} deferPhoto={i !== 0} />
            ),
          }))}
        />
      </div>

      <ShopByOccasion
        locale={locale}
        dictionary={t}
        categories={categories}
        imageAlt={(name) => fill(ui.occasionAlt, { name })}
      />

      <HomeServiceBenefits dictionary={t} />

      <section className="relative overflow-hidden">
        <div className="grid items-stretch lg:grid-cols-2">
          <div className="relative min-h-[380px] sm:min-h-[480px]">
            <Image
              src={studioImage}
              alt={t.home.studioImageAlt}
              fill
              className="object-cover"
              sizes="(min-width: 1024px) 50vw, 100vw"
              quality={68}
              loading="lazy"
            />
          </div>
          <div className="brand-band relative flex flex-col justify-center px-6 py-14 sm:px-12 sm:py-20">
            <Reveal>
              <h2 className="serif text-4xl text-white sm:text-5xl">
                {t.home.fieldTitle}
              </h2>
              <p className="mt-5 max-w-md text-base leading-7 text-white/90 sm:text-lg sm:leading-8">
                {t.home.fieldBody}
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-5 sm:py-20">
        <Reveal>
          <div className="mb-10 flex items-end justify-between gap-3 sm:gap-4">
            <h2 className="serif min-w-0 text-4xl text-forest sm:text-5xl">
              {t.home.featured}
            </h2>
            <Link
              href={`/${locale}/shop`}
              className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-[12px] tracking-[0.16em] text-citrus uppercase border-b border-citrus/50"
            >
              {t.home.viewAll}
            </Link>
          </div>
        </Reveal>
        <div className="grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-10 md:grid-cols-3 lg:grid-cols-4">
          {featured.map((product) => (
            <ProductCard
              key={product.slug}
              product={product}
              locale={locale}
              citySlug={activeCity.slug}
              imageSizes={FEATURED_IMAGE_SIZES}
              dictionary={t}
              myVote={product.id ? voteByProduct.get(product.id) ?? null : null}
            />
          ))}
        </div>
      </section>

      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <Image
            src={personalImage}
            alt={t.home.personalImageAlt}
            fill
            className="object-cover"
            sizes="100vw"
            quality={68}
            loading="lazy"
          />
          <div className="absolute inset-0 bg-forest/45" />
        </div>
        <div className="relative mx-auto flex min-h-[420px] max-w-6xl items-end px-4 py-14 sm:px-5 sm:py-20">
          <Reveal>
            <div className="glass max-w-md rounded-[1.75rem] p-6 shadow-[0_20px_50px_rgba(44,41,38,0.18)] sm:p-8">
              <h2 className="serif text-3xl text-forest sm:text-4xl">
                {t.home.personalTitle}
              </h2>
              <p className="mt-4 text-base leading-7 text-moss">
                {t.home.personalBody}
              </p>
              <Link
                href={`/${locale}/custom`}
                className="mt-7 inline-flex min-h-12 items-center rounded-full bg-citrus px-6 text-sm tracking-[0.08em] text-ivory uppercase"
              >
                {t.home.personalCta}
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <HomeReviews locale={locale} dictionary={t} />

      <StudiosSection
        locale={locale}
        dictionary={t}
        studios={STUDIO_CONTACTS}
      />
    </div>
  );
}
