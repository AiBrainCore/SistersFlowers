import { LEGAL_SELLER } from "@/lib/legal-seller";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Summarises the storefront for LLM / agent crawlers. */
export function GET() {
  const body = `# Sisters Flowers

> Handcrafted flower bouquets and gifts with delivery in Da Nang and Da Lat, Vietnam.
> English and Vietnamese. Studios since 2020.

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

## Seller
- ${LEGAL_SELLER.legalNameVi} (trade name ${LEGAL_SELLER.tradeName})
- Tax / enterprise code (MST): ${LEGAL_SELLER.taxCode}
- Registered address: ${LEGAL_SELLER.addressVi}
- Contact: ${LEGAL_SELLER.phoneDisplay} · ${LEGAL_SELLER.email}

## Services
- Weddings & events: ${siteUrl("/en/weddings")}
- Hotels & business: ${siteUrl("/en/hotels")}
- Flower assistant: ${siteUrl("/en/assistant")}

## Studios
- Public contact: ${LEGAL_SELLER.phoneDisplay}
- Da Lat: 27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng — 0964 889 329, 0904 985 761
- Da Nang: 53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam — 0327 453 536, 0904 985 761. Products sold for Da Lat are also sold for Da Nang.
- WhatsApp: https://wa.me/84327453536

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
