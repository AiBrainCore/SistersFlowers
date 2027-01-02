import type { Locale } from "@/i18n/config";
import { catalogQueryToSearchParams } from "@/lib/catalog-query";
import type { IvorySearchRequest } from "./search";
import type { IvoryCity } from "./types";

/** Open the existing responsive shop with the selections from the conversation. */
export function ivoryShopHref(locale: Locale, city: IvoryCity, request?: IvorySearchRequest) {
  const params = catalogQueryToSearchParams({
    q: request?.sku,
    categories: request?.occasion ? [request.occasion] : undefined,
    productType: request?.productType,
    flowers: request?.flower ? [request.flower] : undefined,
    colors: request?.color ? [request.color] : undefined,
    accents: request?.accent ? [request.accent] : undefined,
    attrStyles: request?.style ? [request.style] : undefined,
    maxPrice: request?.budgetMaxVnd,
    sort: request?.budgetMode === "about" ? "price-desc" : undefined,
  });
  params.set("city", city);
  return `/${locale}/shop?${params}`;
}
