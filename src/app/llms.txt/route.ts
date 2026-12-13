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
- Hộ kinh doanh Sister Flower (trade name Sisters Flowers)
- Tax code (MST): 044192008767
- Registered address: 27T Thi Sach Street, Cam Ly, Da Lat, Lam Dong

## Services
- Weddings & events: ${siteUrl("/en/weddings")}
- Hotels & business: ${siteUrl("/en/hotels")}
- Flower assistant: ${siteUrl("/en/assistant")}

## Studios
- Public contact: 0964 889 329
- Da Lat: 27T Thi Sach Street, Cam Ly, Da Lat, Lam Dong — 0964 889 329, 0904 985 761
- Da Nang: 53 Luong Nhu Hoc, Hoa Cuong, Da Nang — 032 745 3536, 0904 985 761. Products sold for Da Lat are also sold for Da Nang.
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
