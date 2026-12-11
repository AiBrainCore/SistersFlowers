import Image, { getImageProps } from "next/image";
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
import { ImmersiveHero } from "@/components/immersive-hero";
import { ChristmasTreesBanner } from "@/components/christmas-trees-banner";
import { ShopByOccasion } from "@/components/shop-by-occasion";
import { StudiosSection } from "@/components/studios-section";
import { HomeReviews } from "@/components/home-reviews";
import {
  LaunchPromises,
  homeLaunchPromises,
} from "@/components/launch-promises";
import {
  buildPageMetadata,
  buildProductMetaDescription,
  homepageProductListJsonLd,
  organizationJsonLd,
} from "@/lib/seo";
import { averageFromSums } from "@/lib/product-votes";
import { HERO_BOUQUETS, type HeroBouquetItem } from "@/lib/hero-bouquets";
import { STUDIO_CONTACTS } from "@/lib/studio-contacts";
import { pickLocaleText } from "@/lib/locale-text";

const studioImage = "/home/culture-vietnam.jpg";
const personalImage = "/home/personal-custom.jpg";

/** Matches ImmersiveHero main bouquet stage — keep in sync for LCP preload. */
const HERO_LCP_SIZES =
  "(min-width: 1024px) 480px, (min-width: 640px) 400px, 320px";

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

  const heroSlugs = HERO_BOUQUETS.map((entry) => entry.slug);
  const [catalog, categories, heroPublished] = await Promise.all([
    listShopCatalogPage({
      cityId: activeCity.id,
      citySlug: activeCity.slug,
      page: 1,
    }),
    listActiveCategories(),
    prisma.product.findMany({
      where: { published: true, slug: { in: [...heroSlugs] } },
      select: { slug: true },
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
  const heroOk = new Set(heroPublished.map((row) => row.slug));

  const heroBouquets: HeroBouquetItem[] = HERO_BOUQUETS.map((entry) => ({
    slug: heroOk.has(entry.slug) ? entry.slug : null,
    image: entry.image,
    name: locale === "vi" ? entry.nameVi : entry.nameEn,
  }));

  const firstHero = heroBouquets[0]!;
  const { props: heroImageProps } = getImageProps({
    src: firstHero.image,
    alt: firstHero.name,
    width: 640,
    height: 800,
    // 50 is allowlisted in next.config images.qualities (Next 16).
    quality: 50,
    sizes: HERO_LCP_SIZES,
  });
  // Prefer ~640w for the preload `href` — Next's default `src` can be 1600w
  // and that oversized candidate was racing Slow-4G LCP discovery.
  const heroPreloadHref = (() => {
    const srcSet = heroImageProps.srcSet ?? "";
    let bestUrl = heroImageProps.src;
    let bestW = Number.POSITIVE_INFINITY;
    for (const part of srcSet.split(",")) {
      const [url, descriptor] = part.trim().split(/\s+/);
      const width = Number.parseInt(descriptor ?? "", 10);
      if (!url || !Number.isFinite(width)) continue;
      if (width >= 640 && width < bestW) {
        bestUrl = url;
        bestW = width;
      }
    }
    return bestUrl;
  })();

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
      {/* Early LCP discovery — cuts resource-load delay before React hydrates. */}
      <link
        rel="preload"
        as="image"
        href={heroPreloadHref}
        imageSrcSet={heroImageProps.srcSet}
        imageSizes={HERO_LCP_SIZES}
        fetchPriority="high"
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(listLd) }}
      />
      <ImmersiveHero
        locale={locale}
        dictionary={t}
        bouquets={heroBouquets}
      />

      <ChristmasTreesBanner
        locale={locale as Locale}
        copy={t.home.christmasBanner}
      />

      <ShopByOccasion
        locale={locale}
        dictionary={t}
        categories={categories}
      />

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-5 sm:py-16">
        <LaunchPromises items={homeLaunchPromises(t)} />
      </section>

      <section className="relative overflow-hidden">
        <div className="grid items-stretch lg:grid-cols-2">
          <div className="relative min-h-[380px] sm:min-h-[480px]">
            <Image
              src={studioImage}
              alt={
                locale === "vi"
                  ? "Bó hoa Sisters Flowers gói tay tại Việt Nam"
                  : "Hand-wrapped Sisters Flowers bouquet from Vietnam"
              }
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
            alt={
              locale === "vi"
                ? "Puokštė pagal užsakymą Sisters Flowers"
                : "Custom Sisters Flowers bouquet"
            }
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

      <HomeReviews dictionary={t} />

      <StudiosSection
        locale={locale}
        dictionary={t}
        studios={STUDIO_CONTACTS}
      />
    </div>
  );
}
