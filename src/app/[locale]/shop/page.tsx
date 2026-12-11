import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import {
  listProductTypesWithStock,
  listShopCatalogPage,
  parseCatalogSearchParams,
} from "@/lib/products";
import { listActiveCategories } from "@/lib/categories";
import { listAttributesForFilterChips } from "@/lib/catalog-attributes";
import { ProductCard } from "@/components/product-card";
import { CatalogFilters } from "@/components/catalog-filters";
import { CatalogPagination } from "@/components/catalog-pagination";
import { ChristmasTreesBanner } from "@/components/christmas-trees-banner";
import { DeliveryCityBar } from "@/components/delivery-city-bar";
import { buildPageMetadata, shopCatalogJsonLd, siteUrl } from "@/lib/seo";
import { pickLocaleText } from "@/lib/locale-text";
import {
  averageFromSums,
  getVisitorVotesMap,
  readVisitorKey,
} from "@/lib/product-votes";
import { withActivePromotions } from "@/lib/attach-promotions";
import { applyPercentOff } from "@/lib/promotions";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/[locale]/shop">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t } = await getStorefrontDictionary(locale as Locale);
  const raw = await searchParams;
  const query = parseCatalogSearchParams(
    raw as {
      type?: string | string[];
      page?: string | string[];
    },
  );
  // Indexable hub: plain /shop or a single product-type filter.
  // Other filter combos stay canonical to /shop to avoid thin duplicates.
  const typeOnly =
    query.productType &&
    !query.q &&
    !query.categories?.length &&
    query.minPrice == null &&
    query.maxPrice == null &&
    !query.accents?.length &&
    !query.sizes?.length &&
    !query.flowers?.length &&
    !query.colors?.length &&
    !query.attrStyles?.length;
  const pathWithoutLocale = typeOnly
    ? `/shop?type=${encodeURIComponent(query.productType!)}`
    : "/shop";
  return buildPageMetadata({
    locale: locale as Locale,
    title: t.shop.seoTitle,
    description: t.shop.seoDescription,
    pathWithoutLocale,
  });
}

export default async function ShopPage({
  params,
  searchParams,
}: PageProps<"/[locale]/shop">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t, activeCity } = await getStorefrontDictionary(locale);
  const raw = await searchParams;
  const query = parseCatalogSearchParams(
    raw as {
      q?: string | string[];
      category?: string | string[];
      type?: string | string[];
      min?: string | string[];
      max?: string | string[];
      sort?: string | string[];
      accent?: string | string[];
      style?: string | string[];
      attrStyle?: string | string[];
      size?: string | string[];
      flower?: string | string[];
      color?: string | string[];
      page?: string | string[];
    },
  );

  const catalogQuery = {
    ...query,
    cityId: activeCity.id,
    citySlug: activeCity.slug,
  };

  const [
    catalog,
    categories,
    flowerAttrs,
    colorAttrs,
    styleAttrs,
    productTypeSlugs,
  ] = await Promise.all([
      listShopCatalogPage(catalogQuery),
      listActiveCategories(),
      listAttributesForFilterChips("flower"),
      listAttributesForFilterChips("color"),
      listAttributesForFilterChips("style"),
      listProductTypesWithStock(activeCity.id),
    ]);

  const { items: catalogItems, page, totalPages, total } = catalog;
  const products = await withActivePromotions(
    catalogItems,
    activeCity.slug,
  );
  const visitorKey = await readVisitorKey();
  const voteByProduct = await getVisitorVotesMap(
    products.map((p) => p.id).filter(Boolean) as string[],
    visitorKey,
  );

  const catalogLd = shopCatalogJsonLd(locale, {
    name: t.shop.title,
    description: t.shop.intro,
    url: siteUrl(`/${locale}/shop`),
    products: products.map((product) => {
      const name = pickLocaleText(product.names, locale);
      const list = product.price;
      const price =
        product.promoPercentOff != null && product.promoPercentOff > 0
          ? applyPercentOff(list, product.promoPercentOff).price
          : list;
      return {
        name,
        description: pickLocaleText(product.blurb, locale) || name,
        image: product.image,
        price,
        slug: product.slug,
        ratingAverage: averageFromSums(
          product.ratingSum ?? 0,
          product.ratingCount ?? 0,
        ),
        ratingCount: product.ratingCount ?? 0,
      };
    }),
  });

  return (
    <div className="relative overflow-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(catalogLd) }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(176,84,44,0.08),transparent_60%)]"
      />
      <ChristmasTreesBanner
        locale={locale as Locale}
        copy={t.home.christmasBanner}
      />
      <div className="relative mx-auto max-w-6xl px-4 py-6 sm:px-5 sm:py-8">
        <h1 className="serif text-3xl text-forest sm:text-4xl">
          {t.shop.title}
        </h1>
        <p className="mt-1.5 text-sm leading-5 text-moss whitespace-nowrap overflow-x-auto">
          {t.shop.intro}
        </p>

        <CatalogFilters
          locale={locale}
          dictionary={t}
          categories={categories}
          flowerAttrs={flowerAttrs}
          colorAttrs={colorAttrs}
          styleAttrs={styleAttrs}
          initial={query}
          resultCount={total}
          productTypeSlugs={productTypeSlugs}
          leadingToolbar={
            <DeliveryCityBar locale={locale} dictionary={t} />
          }
        >
          {products.length === 0 ? (
            <p className="mt-8 text-sm text-moss">{t.shop.empty}</p>
          ) : (
            <>
              {/* 2 cols mobile/tablet · 3 cols xl — 24 items fill evenly (12×2 / 8×3) */}
              <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-10 md:grid-cols-2 xl:grid-cols-3">
                {products.map((product, index) => (
                  <ProductCard
                    key={product.slug}
                    product={product}
                    locale={locale}
                    citySlug={activeCity.slug}
                    priority={index < 4}
                    dictionary={t}
                    myVote={
                      product.id ? voteByProduct.get(product.id) ?? null : null
                    }
                  />
                ))}
              </div>
              <CatalogPagination
                locale={locale}
                query={query}
                page={page}
                totalPages={totalPages}
                labels={{
                  previous: t.shop.previousPage,
                  next: t.shop.nextPage,
                  page: t.shop.pageLabel,
                }}
              />
            </>
          )}
        </CatalogFilters>
      </div>
    </div>
  );
}
