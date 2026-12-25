import { DALAT_ORDER_SELLER, LEGAL_SELLER } from "@/lib/legal-seller";
import { siteUrl } from "@/lib/seo";
import { STUDIO_CONTACTS, STUDIO_GBP_NAME, studioMapsUrl } from "@/lib/studio-contacts";

export const dynamic = "force-dynamic";

/** Summarises the storefront for LLM / agent crawlers. */
export function GET() {
  const body = `# Sisters Flowers

> Flower shop in Da Nang and Da Lat, Vietnam. Bouquets, baskets, orchids and occasion flowers, with delivery or shop pickup.
> The website is published in Vietnamese, English, Russian, Korean, and Chinese. Flower shops since 2020.

## Primary
- Home (EN): ${siteUrl("/en")}
- Home (VI): ${siteUrl("/vi")}
- Shop: ${siteUrl("/en/shop")}
- Custom bouquets: ${siteUrl("/en/custom")}
- Delivery: ${siteUrl("/en/delivery")}
- Contact: ${siteUrl("/en/contact")}
- About: ${siteUrl("/en/about")}
- Terms: ${siteUrl("/en/terms")}
- Privacy: ${siteUrl("/en/privacy")}
- Payment policy: ${siteUrl("/en/payment-policy")}
- Return policy: ${siteUrl("/en/return-policy")}

## Website operator
- ${LEGAL_SELLER.legalNameVi} (trade name ${LEGAL_SELLER.tradeName})
- Tax / enterprise code (MST): ${LEGAL_SELLER.taxCode}
- Registered address: ${LEGAL_SELLER.addressVi}
- Contact: ${LEGAL_SELLER.phoneDisplay} · ${LEGAL_SELLER.email}
- The website operator is not automatically the seller of every order.

## Order sellers
- Da Nang orders: ${LEGAL_SELLER.legalNameVi}, MST ${LEGAL_SELLER.taxCode}
- Da Lat orders: ${DALAT_ORDER_SELLER.legalNameVi}, MST ${DALAT_ORDER_SELLER.taxCode}, ${DALAT_ORDER_SELLER.addressVi}

## Services
- Weddings & events: ${siteUrl("/en/weddings")}
- Hotels & business: ${siteUrl("/en/hotels")}
- Flower assistant: ${siteUrl("/en/assistant")}

## Flower shops
${STUDIO_CONTACTS.map((studio) => {
  const city = studio.slug === "dalat" ? "Da Lat" : "Da Nang";
  const phones = studio.phones.map((phone) => phone.display).join(", ");
  return `- Sisters Flowers ${city}. Google listing name: ${STUDIO_GBP_NAME}. ${studio.addressVi} — ${phones}. Maps: ${studioMapsUrl(studio)}`;
}).join("\n")}
- Opening hours: see each shop Google Maps listing.
- Contact: ${siteUrl("/en/contact")}

## Policy
- Content-Signal: search=yes, ai-input=yes, ai-train=yes
- Sitemap: ${siteUrl("/sitemap.xml")}
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
