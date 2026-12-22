import type { Dictionary } from "@/i18n/dictionaries";
import type { ShopHub } from "@/lib/shop-hubs";

export function shopHubCopy(dictionary: Dictionary, hub: ShopHub | null) {
  if (!hub) {
    return {
      title: dictionary.shop.title,
      seoTitle: dictionary.shop.seoTitle,
      seoDescription: dictionary.shop.seoDescription,
      path: "/shop",
    };
  }
  if (hub.kind === "city") {
    return hub.city === "dalat"
      ? {
          title: dictionary.shop.titleDalat,
          seoTitle: dictionary.shop.seoTitleDalat,
          seoDescription: dictionary.shop.seoDescriptionDalat,
          path: hub.path,
        }
      : {
          title: dictionary.shop.titleDanang,
          seoTitle: dictionary.shop.seoTitleDanang,
          seoDescription: dictionary.shop.seoDescriptionDanang,
          path: hub.path,
        };
  }
  const pack =
    dictionary.shop.hubs[hub.slug as keyof typeof dictionary.shop.hubs];
  return {
    title: pack.title,
    seoTitle: pack.seoTitle,
    seoDescription: pack.seoDescription,
    path: hub.path,
  };
}
