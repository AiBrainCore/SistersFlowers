import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries";
import type { Product } from "@/data/products";
import { ProductImage } from "@/components/product-image";
import { SalePrice } from "@/components/sale-price";
import { ProductEngagementBar } from "@/components/product-engagement";
import { getNetworkListPrice, offeredNetworkSizes } from "@/lib/network-pricing";
import { applyPercentOff } from "@/lib/promotions-core";
import {
  isOnSale,
  productUsesSizeLadder,
} from "@/lib/product-sizes";
import { getProductType } from "@/lib/product-types";
import { engagementFromProduct } from "@/lib/product-votes";
import { localizedName, pickLocaleText } from "@/lib/locale-text";

function salePercentOff(price: number, compareAt: number) {
  if (!(compareAt > price) || price <= 0) return 0;
  return Math.max(1, Math.round(((compareAt - price) / compareAt) * 100));
}

export function ProductCard({
  product,
  locale,
  citySlug: _citySlug,
  storeCode,
  priority = false,
  imageLoading,
  imageSizes = "(min-width: 1280px) 33vw, 50vw",
  dictionary,
  myVote = null,
}: {
  product: Product;
  locale: Locale;
  citySlug?: string;
  /** Keep the studio on the next product URL when the current page has one. */
  storeCode?: string | null;
  /** First-row cards — improves LCP on shop. */
  priority?: boolean;
  imageLoading?: "high" | "eager";
  imageSizes?: string;
  dictionary?: Dictionary;
  /** Visitor's saved like/stars for this product (from sf_vote cookie). */
  myVote?: { liked: boolean; stars: number | null } | null;
}) {
  const usesLadder = productUsesSizeLadder(product.productType);
  const from = usesLadder && offeredNetworkSizes(product).length > 0;
  // ONE PRICE network list + optional Promotion % (legacy compareAt ignored).
  const list = getNetworkListPrice(product);
  const priced =
    product.promoPercentOff != null && product.promoPercentOff > 0
      ? applyPercentOff(list, product.promoPercentOff)
      : { price: list, compareAt: null as number | null };
  const onSale = isOnSale(priced.price, priced.compareAt);
  const percentOff =
    onSale && priced.compareAt != null
      ? salePercentOff(priced.price, priced.compareAt)
      : 0;
  const typeMeta = getProductType(product.productType || "bouquet");
  const typeLabel = localizedName(typeMeta, locale);
  const name = pickLocaleText(product.names, locale);
  const alt =
    pickLocaleText(product.imageAlt, locale).trim() || name;
  const fromLabel =
    dictionary?.product?.fromPrice ||
    ({ vi: "Từ", en: "From", ru: "От", ko: "부터", zh: "起" }[locale] ??
      "From");
  const href = storeCode
    ? `/${locale}/shop/${product.slug}?store_code=${encodeURIComponent(storeCode)}`
    : `/${locale}/shop/${product.slug}`;

  return (
    // Article shell — Link must NOT wrap star buttons (nested interactive /
    // stopPropagation was making product opens feel dead or racey on mobile).
    <article className="group flex h-full flex-col [perspective:900px]">
      <Link
        href={href}
        // force-dynamic PDP RSC payloads — default Link prefetch stacks cost
        // as guests scroll more catalog pages in one session.
        prefetch={false}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-white shadow-[0_12px_28px_rgba(44,41,38,0.08)] transition duration-500 ease-out will-change-transform group-hover:-translate-y-1.5 group-hover:shadow-[0_20px_40px_rgba(176,84,44,0.16)] motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
          <ProductImage
            src={product.image}
            fallback={product.imageFallback}
            alt={alt}
            fill
            priority={imageLoading ? undefined : priority}
            loading={imageLoading ? "eager" : undefined}
            fetchPriority={imageLoading === "high" ? "high" : undefined}
            className="object-cover transition duration-700 ease-out group-hover:scale-[1.05] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            sizes={imageSizes}
          />
          {onSale && percentOff > 0 ? (
            <span
              className="absolute left-2 top-2 z-[1] flex h-12 w-12 items-center justify-center rounded-full bg-[#C24712] shadow-[0_6px_14px_rgba(194,71,18,0.4)] sm:h-[3.25rem] sm:w-[3.25rem]"
              aria-label={`-${percentOff}%`}
            >
              <span className="text-[12px] font-extrabold leading-none tracking-tight text-white sm:text-[13px]">
                −{percentOff}%
              </span>
            </span>
          ) : null}
          <span className="absolute right-2 top-2 rounded-full bg-cream/95 px-2.5 py-1 text-[10px] tracking-[0.12em] text-forest uppercase shadow-sm">
            {typeLabel}
          </span>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-forest/25 to-transparent opacity-0 transition duration-500 group-hover:opacity-100 motion-reduce:hidden" />
        </div>
        <div className="mt-3 flex min-h-[4.5rem] flex-1 flex-col gap-1 px-0.5">
          <h3 className="serif line-clamp-2 text-lg leading-snug text-forest sm:text-xl">
            {name}
          </h3>
          {product.sku ? (
            <p className="text-[10px] tracking-[0.1em] text-moss/75 uppercase">
              SKU{" "}
              <span className="font-medium tracking-[0.04em] text-forest/85 normal-case">
                {product.sku}
              </span>
            </p>
          ) : null}
          {/* Price above stars — primary commerce signal stays closest to the name. */}
          <p className="mt-auto pt-1">
            <SalePrice
              price={priced.price}
              compareAt={priced.compareAt}
              locale={locale}
              from={from}
              fromLabel={fromLabel}
            />
          </p>
        </div>
      </Link>
      {dictionary && product.id ? (
        <div className="mt-1.5 px-0.5">
          <ProductEngagementBar
            productId={product.id}
            slug={product.slug}
            locale={locale}
            compact
            initial={engagementFromProduct(product, myVote)}
            labels={{
              rate: dictionary.product.rate,
              ratings: dictionary.product.ratings,
              thanks: dictionary.product.thanks,
            }}
          />
        </div>
      ) : null}
    </article>
  );
}
