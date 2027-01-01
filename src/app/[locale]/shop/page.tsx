import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import {
  countShopCatalog,
  listProductTypesWithStock,
  listShopCatalogPage,
} from "@/lib/products";
import { DANANG_SALES_HUBS, danangSalesPath, parseShopSearch, resolveShopHub, shopCanonicalPath } from "@/lib/shop-hubs";
import { SHOP_PAGE_SIZE } from "@/lib/catalog-query";
import { shopHubCopy } from "@/lib/shop-hub-copy";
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
import { attachPromosToProducts } from "@/lib/attach-promotions";
import { applyPercentOff, listActivePromotions } from "@/lib/promotions";
import { formatVnd } from "@/data/products";
import { cityDisplayName } from "@/lib/city-display";
import {
  FREE_DELIVERY_MAX_KM,
  FREE_DELIVERY_MIN_SUBTOTAL_VND,
} from "@/lib/free-delivery";
import { STUDIO_CONTACTS, studioPrimaryPhone } from "@/lib/studio-contacts";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: PageProps<"/[locale]/shop">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary: t, activeCity } = await getStorefrontDictionary(locale as Locale);
  const raw = await searchParams;
  // Indexable listing sequences have their own canonical for each real page.
  // Combined filters remain consolidated under /shop.
  const hub = resolveShopHub(raw);
  const copy = shopHubCopy(t, hub, locale as Locale);
  const query = parseShopSearch(raw);
  let canonicalPath = shopCanonicalPath(raw);
  let emptyLocal = false;
  if (hub?.kind === "local" || ((query.page ?? 1) > 1 && canonicalPath.includes("page="))) {
    const total = await countShopCatalog({
      ...query,
      page: undefined,
      cityId: activeCity.id,
      citySlug: activeCity.slug,
    });
    emptyLocal = hub?.kind === "local" && total === 0;
    const lastPage = Math.max(1, Math.ceil(total / SHOP_PAGE_SIZE));
    canonicalPath = shopCanonicalPath(raw, Math.min(query.page ?? 1, lastPage));
  }
  const metadata = buildPageMetadata({
    locale: locale as Locale,
    title: copy.seoTitle,
    description: copy.seoDescription,
    pathWithoutLocale: canonicalPath,
  });
  return emptyLocal ? { ...metadata, robots: { index: false, follow: true } } : metadata;
}

export default async function ShopPage({
  params,
  searchParams,
}: PageProps<"/[locale]/shop">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t, activeCity } = await getStorefrontDictionary(locale);
  const raw = await searchParams;
  const hub = resolveShopHub(raw as Record<string, string | string[] | undefined>);
  const hubCopy = shopHubCopy(t, hub, locale);
  const query = parseShopSearch(
    raw as Record<string, string | string[] | undefined>,
  );

  const catalogQuery = {
    ...query,
    cityId: activeCity.id,
    citySlug: activeCity.slug,
  };

  // These reads are independent of each other; only visitor votes need the
  // catalog's product IDs. Start everything as early as possible.
  const catalogPromise = listShopCatalogPage(catalogQuery);
  const localLinksPromise = hub?.kind === "city" && hub.city === "danang"
    ? Promise.all(DANANG_SALES_HUBS.map(async (item) => {
        const path = danangSalesPath(item);
        const localRaw = { city: "danang", [item.facet]: item.slug };
        const count = await countShopCatalog({
          ...parseShopSearch(localRaw), cityId: activeCity.id, citySlug: activeCity.slug,
        });
        const localHub = resolveShopHub(localRaw);
        return { path, count, title: shopHubCopy(t, localHub, locale).title };
      }))
    : Promise.resolve([]);
  const votesPromise = Promise.all([catalogPromise, readVisitorKey()]).then(
    ([catalog, visitorKey]) =>
      getVisitorVotesMap(
        catalog.items.map((p) => p.id).filter(Boolean) as string[],
        visitorKey,
      ),
  );
  const [
    catalog,
    categories,
    flowerAttrs,
    colorAttrs,
    styleAttrs,
    productTypeSlugs,
    promotions,
    voteByProduct,
    localLinks,
  ] = await Promise.all([
      catalogPromise,
      listActiveCategories(),
      listAttributesForFilterChips("flower"),
      listAttributesForFilterChips("color"),
      listAttributesForFilterChips("style"),
      listProductTypesWithStock(activeCity.id),
      listActivePromotions(),
      votesPromise,
      localLinksPromise,
    ]);

  const { items: catalogItems, page, totalPages, total } = catalog;
  const products = attachPromosToProducts(catalogItems, promotions, activeCity.id);
  const studio = STUDIO_CONTACTS.find((item) => item.slug === activeCity.slug);
  const studioPhone = studio ? studioPrimaryPhone(studio) : null;
  const branch = activeCity.primaryBranch;
  const address = branch
    ? locale === "vi" ? branch.addressVi : branch.addressEn || branch.addressVi
    : studio
      ? locale === "vi" ? studio.addressVi : studio.addressEn
      : "";

  const catalogLd = shopCatalogJsonLd(locale, {
    name: hubCopy.title,
    description: hub ? hubCopy.seoDescription : t.shop.intro,
    url: siteUrl(`/${locale}${shopCanonicalPath(raw, page)}`),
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
        sku: product.sku,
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
      <div className="relative mx-auto max-w-6xl px-4 py-4 sm:px-5 sm:py-8">
        <h1 className="serif text-3xl text-forest sm:text-4xl">
          {hubCopy.title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-5 text-moss sm:leading-6">
          {hub?.kind === "city"
            ? t.shop.cityIntro.replaceAll("{city}", cityDisplayName(activeCity, locale))
            : hub?.kind === "local" ? hubCopy.seoDescription : t.shop.intro}
        </p>
        {studio && studioPhone ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs leading-5 text-moss">
            <p className="w-full font-medium text-forest sm:w-auto">
              {t.shop.freeDeliveryInfo
                .replace("{km}", String(FREE_DELIVERY_MAX_KM))
                .replace("{amount}", formatVnd(FREE_DELIVERY_MIN_SUBTOTAL_VND, locale))}
            </p>
            <p className="min-w-0 break-words">
              <span className="sr-only">{t.shop.studioAddress}: </span>
              {address}
              <span aria-hidden="true"> · </span>
              <a
                href={`tel:+${studioPhone.digits}`}
                className="whitespace-nowrap py-1 font-medium text-citrus underline underline-offset-2"
                aria-label={`${t.shop.studioPhone}: ${studioPhone.display}`}
              >
                {studioPhone.display}
              </a>
            </p>
          </div>
        ) : null}

        {localLinks.some((item) => item.count > 0) && (
          <nav className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-citrus">
            {localLinks.filter((item) => item.count > 0).map((item) => (
              <Link key={item.path} href={`/${locale}${item.path}`} className="underline underline-offset-2">
                {item.title}
              </Link>
            ))}
          </nav>
        )}

        <CatalogFilters
          city={raw.city}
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
                    imageLoading={
                      index === 0 ? "high" : index < 3 ? "eager" : undefined
                    }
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
                city={raw.city}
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
      <ChristmasTreesBanner
        locale={locale as Locale}
        copy={t.home.christmasBanner}
        compact
      />
    </div>
  );
}
