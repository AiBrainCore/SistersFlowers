import type { Locale } from "@/i18n/config";
import { siteUrl } from "@/lib/seo";

/** Compact homepage representation for Accept: text/markdown agents. */
export function homeMarkdown(locale: Locale) {
  const shop = siteUrl(`/${locale}/shop`);
  return `# Sisters Flowers

Handcrafted flower bouquets and gifts — delivery in Da Nang and Da Lat, Vietnam.

## Shop
- Bouquets: ${shop}
- Custom: ${siteUrl(`/${locale}/custom`)}
- Delivery: ${siteUrl(`/${locale}/delivery`)}
- Contact: ${siteUrl(`/${locale}/contact`)}
- About: ${siteUrl(`/${locale}/about`)}
- Terms: ${siteUrl(`/${locale}/terms`)}
- Privacy: ${siteUrl(`/${locale}/privacy`)}
- Payment policy: ${siteUrl(`/${locale}/payment-policy`)}
- Return policy: ${siteUrl(`/${locale}/return-policy`)}

## Seller
- Hộ kinh doanh Sister Flower (Sisters Flowers), MST 044192008767
- Registered address: Da Lat studio — see Contact

## Studios
- Da Nang — 53 Luong Nhu Hoc, Hoa Cuong Bac, Hai Chau — 0904 985 761 / 032 745 3536
- Da Lat — 27T Thi Sach Street, Cam Ly — 0904 985 761 / 0964 889 329
- WhatsApp: https://wa.me/84327453536

Prices are listed on ${shop} in VND (no login required).
`;
}
