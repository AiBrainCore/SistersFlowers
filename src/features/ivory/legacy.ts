import type { Locale } from "@/i18n/config";
import { isLocale } from "@/i18n/config";
import { getCityBySlug } from "@/lib/locations";
import { getProductBySlug } from "@/lib/products";
import { storeCodeForCitySlug } from "@/lib/local-stores";
import { ivoryCopy } from "./copy";
import { toCard } from "./reply";
import type { IvoryCatalogPayload, IvoryCity, IvoryProductCard } from "./types";

const PRODUCT_URL =
  /(?:https:\/\/sistersflowers\.vn)?\/(vi|en|ru|ko|zh)\/shop\/([a-z0-9-]+)(?:\?[^\s]*)?/gi;

export function productSlugsInText(body: string) {
  const slugs: string[] = [];
  for (const match of body.matchAll(PRODUCT_URL)) {
    const slug = match[2];
    if (slug && !slugs.includes(slug)) slugs.push(slug);
  }
  return slugs.slice(0, 8);
}

function unavailableCopy(locale: Locale) {
  if (locale === "vi") return "Sản phẩm này hiện không còn bán.";
  if (locale === "ru") return "Этот товар сейчас недоступен.";
  if (locale === "ko") return "이 상품은 지금 판매하지 않습니다.";
  if (locale === "zh") return "这件商品目前无法购买。";
  return "This product is no longer available.";
}

/** Build display cards for older messages that only stored product URLs. Does not rewrite stored history. */
export async function legacyCatalogPayload(input: {
  body: string;
  locale: string;
  city: IvoryCity;
}): Promise<IvoryCatalogPayload | null> {
  const slugs = productSlugsInText(input.body);
  if (!slugs.length) return null;
  const locale: Locale = isLocale(input.locale) ? input.locale : "vi";
  const copy = ivoryCopy[locale];
  const cityRow = await getCityBySlug(input.city);
  const cards: IvoryProductCard[] = [];
  for (const slug of slugs) {
    const product = await getProductBySlug(slug, {
      cityId: cityRow?.id,
      citySlug: input.city,
    });
    if (!product || product.published === false || product.price <= 0) {
      const store = storeCodeForCitySlug(input.city);
      cards.push({
        slug,
        sku: "",
        name: slug,
        priceVnd: 0,
        priceLabel: "",
        imageUrl: "",
        href: `/${locale}/shop/${slug}?store_code=${store || ""}`,
        unavailable: true,
        unavailableLabel: unavailableCopy(locale),
      });
      continue;
    }
    cards.push(toCard(product, locale, input.city));
  }
  const intro = input.body
    .replace(PRODUCT_URL, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return {
    kind: "catalog",
    intro,
    exact: cards,
    alternatives: [],
    viewAllHref: `/${locale}/shop?city=${input.city}`,
    viewAllLabel: copy.viewAll,
    viewProductLabel: copy.viewProduct,
  };
}
