import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { isLocale, type Locale } from "@/i18n/config";
import { getStorefrontDictionary } from "@/lib/storefront";
import {
  getProductBySlug,
  listRelatedProducts,
} from "@/lib/products";
import { listActiveAddons } from "@/lib/addons";
import { getContactSettings } from "@/lib/product-contact-settings";
import { ProductPurchase } from "@/components/product-purchase";
import { ProductCard } from "@/components/product-card";
import { ProductGallery } from "@/components/product-gallery";
import { SalePrice } from "@/components/sale-price";
import {
  buildPageMetadata,
  buildProductMetaDescription,
  productJsonLd,
  seoPublicUrl,
} from "@/lib/seo";
import { hasAnySizePrice } from "@/lib/product-sizes";
import { productGalleryImages } from "@/lib/product-gallery-images";
import { ProductEngagementBar } from "@/components/product-engagement";
import {
  averageFromSums,
  engagementFromProduct,
  getVisitorVote,
  getVisitorVotesMap,
  readVisitorKey,
} from "@/lib/product-votes";
import { pickLocaleText } from "@/lib/locale-text";
import {
  withActivePromotion,
  withActivePromotions,
} from "@/lib/attach-promotions";
import { applyPercentOff } from "@/lib/promotions";

/** City cookie still forces dynamic; data paths below are short-cached. */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/shop/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isLocale(locale)) return {};
  const { dictionary, activeCity } = await getStorefrontDictionary(
    locale as Locale,
  );
  const product = await getProductBySlug(slug, {
    cityId: activeCity.id,
    citySlug: activeCity.slug,
  });
  if (!product) return {};
  const name = pickLocaleText(product.names, locale as Locale);
  const deliveryHint = `${dictionary.footer.flowerDeliveryDanang} · ${dictionary.footer.flowerDeliveryDalat}`;
  const customSeoTitle = pickLocaleText(
    product.seoTitle,
    locale as Locale,
  ).trim();
  const seoTitle =
    customSeoTitle || `${name} | ${dictionary.shop.productSeoTitleSuffix}`;
  const description = buildProductMetaDescription({
    name,
    seoDescription: pickLocaleText(product.seoDescription, locale as Locale),
    blurb: pickLocaleText(product.blurb, locale as Locale),
    story: pickLocaleText(product.story, locale as Locale),
    deliveryHint,
  });
  const meta = buildPageMetadata({
    locale: locale as Locale,
    title: seoTitle,
    description,
    pathWithoutLocale: `/shop/${slug}`,
  });
  const alt =
    pickLocaleText(product.imageAlt, locale as Locale).trim() || name;
  if (product.image) {
    const imageUrl = product.image.startsWith("http")
      ? product.image
      : seoPublicUrl(product.image);
    meta.openGraph = {
      ...meta.openGraph,
      images: [{ url: imageUrl, alt }],
    };
    meta.twitter = {
      ...meta.twitter,
      images: [{ url: imageUrl, alt }],
    };
  }
  return meta;
}

export default async function ProductPage({
  params,
}: PageProps<"/[locale]/shop/[slug]">) {
  const { locale, slug } = await params;
  if (!isLocale(locale)) notFound();
  const { dictionary: t, activeCity } = await getStorefrontDictionary(locale);
  const product = await getProductBySlug(slug, {
    cityId: activeCity.id,
    citySlug: activeCity.slug,
  });
  if (!product) notFound();
  const contactSettings = await getContactSettings(activeCity.slug);
  const visitorKey = await readVisitorKey();
  const [productWithPromo, relatedRaw, addons, myVote] = await Promise.all([
    withActivePromotion(product, activeCity.slug),
    listRelatedProducts({
      excludeSlug: slug,
      productType: product.productType,
      cityId: activeCity.id,
      citySlug: activeCity.slug,
      take: 4,
    }),
    listActiveAddons(),
    product.id ? getVisitorVote(product.id, visitorKey) : Promise.resolve(null),
  ]);
  const others = await withActivePromotions(relatedRaw, activeCity.slug);
  const relatedVotes = await getVisitorVotesMap(
    others.map((p) => p.id).filter(Boolean) as string[],
    visitorKey,
  );

  const pageUrl = seoPublicUrl(`/${locale}/shop/${slug}`);
  const ratingAverage = averageFromSums(
    productWithPromo.ratingSum ?? 0,
    productWithPromo.ratingCount ?? 0,
  );
  const productName = pickLocaleText(productWithPromo.names, locale);
  const productStory = pickLocaleText(productWithPromo.story, locale);
  const productTag = pickLocaleText(productWithPromo.tags, locale);
  const productAlt =
    pickLocaleText(productWithPromo.imageAlt, locale).trim() || productName;
  const jsonLdDescription = buildProductMetaDescription({
    name: productName,
    seoDescription: pickLocaleText(productWithPromo.seoDescription, locale),
    blurb: pickLocaleText(productWithPromo.blurb, locale),
    story: productStory,
    deliveryHint: `${t.footer.flowerDeliveryDanang} · ${t.footer.flowerDeliveryDalat}`,
  });
  const displayPrice =
    productWithPromo.promoPercentOff != null &&
    productWithPromo.promoPercentOff > 0
      ? applyPercentOff(
          productWithPromo.price,
          productWithPromo.promoPercentOff,
        ).price
      : productWithPromo.price;
  const jsonLd = productJsonLd({
    locale,
    name: productName,
    description: jsonLdDescription || productStory,
    image: productWithPromo.image,
    price: displayPrice,
    url: pageUrl,
    sku: productWithPromo.sku,
    ratingAverage,
    ratingCount: productWithPromo.ratingCount ?? 0,
  });
  const engagementLabels = {
    rate: t.product.rate,
    ratings: t.product.ratings,
    thanks: t.product.thanks,
  };

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <section className="border-b border-forest/5 bg-[linear-gradient(165deg,#fff8f2_0%,#f3ebe0_50%,#f7efe6_100%)]">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:gap-8 sm:px-6 sm:py-8 lg:grid-cols-2 lg:items-start lg:gap-10 lg:px-8 lg:py-8">
          <div className="w-full lg:sticky lg:top-24">
            <ProductGallery
              key={productWithPromo.slug}
              images={productGalleryImages({
                slug: productWithPromo.slug,
                productType: productWithPromo.productType,
                image: productWithPromo.image,
                imageFallback: productWithPromo.imageFallback,
                alt: productAlt,
              })}
            />
          </div>
          <div className="glass flex w-full flex-col rounded-[1.5rem] p-5 sm:p-6">
            <p className="text-[11px] tracking-[0.24em] text-citrus uppercase">
              {t.product.handmade}
            </p>
            <h1 className="serif mt-2 text-3xl text-forest sm:text-4xl">
              {productName}
            </h1>
            {productWithPromo.sku ? (
              <p className="mt-2 text-[11px] tracking-[0.12em] text-moss/80">
                {t.product.skuLabel}{" "}
                <span className="font-semibold tracking-[0.06em] text-forest">
                  {productWithPromo.sku}
                </span>
              </p>
            ) : null}
            {(() => {
              const tag = productTag.trim();
              const name = productName.trim();
              // Skip tags that repeat the product title (e.g. “Romantic Rose Bouquet”).
              const fold = (value: string) =>
                value
                  .normalize("NFD")
                  .replace(/\p{M}/gu, "")
                  .toLowerCase()
                  .replace(/[^a-z0-9\s]/g, " ")
                  .replace(/\s+/g, " ")
                  .trim();
              const tagFold = fold(tag);
              const nameFold = fold(name);
              const looksLikeSecondTitle =
                /\b(bouquet|bó hoa|bo hoa)\b/i.test(tag) ||
                tagFold === nameFold ||
                (tagFold.length > 0 &&
                  (nameFold.includes(tagFold) || tagFold.includes(nameFold)));
              if (!tag || looksLikeSecondTitle) return null;
              return (
                <p className="mt-3 text-xs tracking-[0.14em] text-moss uppercase">
                  {tag}
                </p>
              );
            })()}
            <p className="mt-4 max-w-md text-sm leading-6 text-moss line-clamp-4 sm:line-clamp-5">
              {product.story[locale]}
            </p>
            {productWithPromo.id ? (
              <ProductEngagementBar
                key={`engage-${productWithPromo.id}`}
                productId={productWithPromo.id}
                slug={productWithPromo.slug}
                locale={locale}
                initial={engagementFromProduct(productWithPromo, myVote)}
                labels={engagementLabels}
              />
            ) : null}
            {!hasAnySizePrice(productWithPromo.sizePrices) ? (
              <div className="mt-6">
                <SalePrice
                  price={
                    productWithPromo.promoPercentOff != null &&
                    productWithPromo.promoPercentOff > 0
                      ? applyPercentOff(
                          productWithPromo.price,
                          productWithPromo.promoPercentOff,
                        ).price
                      : productWithPromo.price
                  }
                  compareAt={
                    productWithPromo.promoPercentOff != null &&
                    productWithPromo.promoPercentOff > 0
                      ? applyPercentOff(
                          productWithPromo.price,
                          productWithPromo.promoPercentOff,
                        ).compareAt
                      : null
                  }
                  locale={locale}
                  size="lg"
                />
              </div>
            ) : null}
            <ProductPurchase
              key={`buy-${productWithPromo.slug}`}
              product={productWithPromo}
              locale={locale}
              dictionary={t}
              addons={addons}
              contactSettings={contactSettings}
              publicProductUrl={seoPublicUrl(`/${locale}/shop/${encodeURIComponent(slug)}`)}
            />
          </div>
        </div>
      </section>
      {others.length ? (
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-5 sm:py-16">
          <h2 className="serif text-3xl text-forest sm:text-4xl">
            {t.product.more}
          </h2>
          <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-7 sm:gap-x-4 sm:gap-y-10 lg:grid-cols-4">
            {others.map((item) => (
              <ProductCard
                key={item.slug}
                product={item}
                locale={locale}
                citySlug={activeCity.slug}
                dictionary={t}
                myVote={item.id ? relatedVotes.get(item.id) ?? null : null}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
