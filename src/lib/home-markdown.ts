import type { Locale } from "@/i18n/config";
import { DALAT_ORDER_SELLER, LEGAL_SELLER } from "@/lib/legal-seller";
import { siteUrl } from "@/lib/seo";

/** Compact homepage representation for Accept: text/markdown agents. */
export function homeMarkdown(locale: Locale) {
  const shop = siteUrl(`/${locale}/shop`);
  return `# Sisters Flowers

Handcrafted flower bouquets and gifts — delivery in Da Nang and Da Lat, Vietnam.

## Shop
- Bouquets: ${shop}
- Holiday flowers in Da Nang: ${siteUrl(`/${locale}/holidays?city=danang`)}
- Holiday flowers in Da Lat: ${siteUrl(`/${locale}/holidays?city=dalat`)}
- Custom: ${siteUrl(`/${locale}/custom`)}
- Delivery: ${siteUrl(`/${locale}/delivery`)}
- Contact: ${siteUrl(`/${locale}/contact`)}
- About: ${siteUrl(`/${locale}/about`)}
- Terms: ${siteUrl(`/${locale}/terms`)}
- Privacy: ${siteUrl(`/${locale}/privacy`)}
- Payment policy: ${siteUrl(`/${locale}/payment-policy`)}
- Return policy: ${siteUrl(`/${locale}/return-policy`)}

## Website operator
- ${LEGAL_SELLER.legalNameVi} (${LEGAL_SELLER.tradeName}), MST ${LEGAL_SELLER.taxCode}
- Registered address: ${LEGAL_SELLER.addressVi}
- Contact: ${LEGAL_SELLER.phoneDisplay} · ${LEGAL_SELLER.email}

## Order sellers
- Da Nang: ${LEGAL_SELLER.legalNameVi}, MST ${LEGAL_SELLER.taxCode}
- Da Lat: ${DALAT_ORDER_SELLER.legalNameVi}, MST ${DALAT_ORDER_SELLER.taxCode}

## Studios
- Sisters Flowers Da Nang — 53 Lương Nhữ Hộc, Phường Hòa Cường, Thành phố Đà Nẵng, Việt Nam — 032 745 3536 / 0904 985 761
- Sisters Flowers Da Lat — 27T Đường Thi Sách, Cam Ly - Đà Lạt, Lâm Đồng — 0904 985 761 / 0964 889 329
- Opening hours are listed on each studio Google Maps page.

Prices are listed on ${shop} in VND (no login required).
`;
}
