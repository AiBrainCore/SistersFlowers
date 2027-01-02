import { localeHtmlLang, locales } from "@/i18n/config";
import {
  FREE_DELIVERY_MAX_KM,
  FREE_DELIVERY_MIN_SUBTOTAL_VND,
} from "@/lib/free-delivery";
import { DALAT_ORDER_SELLER, LEGAL_SELLER } from "@/lib/legal-seller";
import { siteUrl } from "@/lib/seo";
import { en as holidayCopy } from "@/i18n/holidays/en";
import { CITY_QUERY_SLUGS } from "@/lib/city-slugs";
import { CITY_LOCALE_NAMES } from "@/lib/city-display";
import { HOLIDAY_SLUGS, fillHolidayCopy, holidayPath } from "@/lib/holidays";
import {
  STUDIO_CONTACTS,
  STUDIO_GBP_NAME,
  studioMapsUrl,
} from "@/lib/studio-contacts";

const languageNames: Record<(typeof locales)[number], string> = {
  vi: "Vietnamese",
  en: "English",
  ru: "Russian",
  ko: "Korean",
  zh: "Chinese",
};

function link(label: string, path: string, description: string) {
  return `- [${label}](${siteUrl(path)}): ${description}`;
}

/** Public Markdown summary for agents. Contains no private routes or customer data. */
export function buildLlmsTxt() {
  const studios = STUDIO_CONTACTS.map((studio) => {
    const city = studio.slug === "dalat" ? "Da Lat" : "Da Nang";
    const phones = studio.phones.map((phone) => phone.display).join(", ");
    return `- [${city} studio](${studioMapsUrl(studio)}): Sisters Flowers ${city}, Google listing name ${STUDIO_GBP_NAME}. ${studio.addressVi}. Phones: ${phones}.`;
  }).join("\n");

  const languages = locales
    .map((locale) =>
      link(
        `${languageNames[locale]} home`,
        `/${locale}`,
        `Storefront home page in ${languageNames[locale]} (${localeHtmlLang[locale]}).`,
      ),
    )
    .join("\n");

  const holidays = CITY_QUERY_SLUGS.flatMap((city) => [
    link(`Holiday flowers in ${CITY_LOCALE_NAMES[city]!.en}`, `/en${holidayPath(null, city)}`, fillHolidayCopy(holidayCopy.ui.indexDescription, "en", city)),
    ...HOLIDAY_SLUGS.map((slug) => link(
      fillHolidayCopy(holidayCopy.items[slug].title, "en", city),
      `/en${holidayPath(slug, city)}`,
      fillHolidayCopy(holidayCopy.items[slug].seoDescription, "en", city),
    )),
  ]).join("\n");

  return `# Sisters Flowers

> Sisters Flowers is a flower shop in Da Nang and Da Lat, Vietnam. The studios make fresh bouquets, flower baskets, and occasion flowers, with delivery or shop pickup. The website is published in Vietnamese, English, Russian, Korean, and Chinese.

## Main resources

${link("Official website", "/", "Sisters Flowers storefront. The bare domain opens the Vietnamese home page.")}
${link("Da Nang flower catalog", "/vi/shop?city=danang", "Flowers available for customers ordering from the Da Nang studio.")}
${link("Da Lat flower catalog", "/vi/shop?city=dalat", "Flowers available for customers ordering from the Da Lat studio.")}
${languages}

## Flower catalogs

${link("Da Nang catalog in English", "/en/shop?city=danang", "English catalog for the Da Nang studio.")}
${link("Da Lat catalog in English", "/en/shop?city=dalat", "English catalog for the Da Lat studio.")}
${link("Bouquets", "/vi/shop?type=bouquet", "Bouquet catalog.")}
${link("Birthday flowers", "/vi/shop?category=birthday", "Birthday flower catalog.")}
${link("Roses", "/vi/shop?flower=rose", "Rose catalog.")}
${link("Custom bouquets", "/vi/custom", "Custom bouquet requests.")}

## Holiday flowers

${holidays}

## Flower delivery and ordering

${link("Delivery information", "/vi/delivery", "Delivery areas and ordering guidance for both studios.")}
${link("English delivery information", "/en/delivery", "Delivery information in English.")}
- Free delivery applies within ${FREE_DELIVERY_MAX_KM} km when the flower subtotal is at least ${FREE_DELIVERY_MIN_SUBTOTAL_VND.toLocaleString("en-US")} VND, for Da Nang and Da Lat. Other delivery fees depend on the confirmed address.
${link("Contact and studios", "/vi/contact", "Studio addresses, phones, and contact options.")}
${link("Flower assistant", "/vi/assistant", "Public flower shopping assistant.")}

## Customer information

${link("About Sisters Flowers", "/vi/about", "Studio background.")}
${link("Workshops", "/vi/workshops", "Public flower workshops.")}
${link("Weddings and events", "/vi/weddings", "Wedding and event flowers.")}
${link("Hotels and business", "/vi/hotels", "Hotel and business flower service.")}
${link("Terms", "/vi/terms", "Website terms.")}
${link("Privacy", "/vi/privacy", "Privacy policy.")}
${link("Payment policy", "/vi/payment-policy", "How orders are paid.")}
${link("Return policy", "/vi/return-policy", "Returns and complaints.")}

## Studios and sellers

- Website operator: ${LEGAL_SELLER.legalNameVi}, MST ${LEGAL_SELLER.taxCode}, ${LEGAL_SELLER.addressVi}. Contact: ${LEGAL_SELLER.phoneDisplay}, ${LEGAL_SELLER.email}.
- Da Nang orders are sold by ${LEGAL_SELLER.legalNameVi}, MST ${LEGAL_SELLER.taxCode}.
- Da Lat orders are sold by ${DALAT_ORDER_SELLER.legalNameVi}, MST ${DALAT_ORDER_SELLER.taxCode}, ${DALAT_ORDER_SELLER.addressVi}.
${studios}
- Opening hours are shown on each studio Google Maps listing. This site does not publish a fixed opening-hour schedule.

## Flower care and editorial resources

${link("Journal", "/vi/journal", "Flower guides and studio articles.")}
${link("How to keep cut flowers fresh longer", "/vi/journal/how-to-keep-cut-flowers-fresh-longer", "Public flower-care guide.")}
${link("English flower-care guide", "/en/journal/how-to-keep-cut-flowers-fresh-longer", "The same flower-care guide in English.")}

## Optional

${link("Sitemap", "/sitemap.xml", "Public sitemap of indexable pages.")}
`;
}
