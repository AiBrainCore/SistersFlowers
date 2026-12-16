# 02 — Business and Strategy

Verification date: 2026-12-12. Sources: code, docs, journal seed copy, public pages. Founder interviews were not available.

## Identity

| Item | Finding | Label |
| --- | --- | --- |
| Trade name | Sisters Flowers | FACT |
| Domain | sistersflowers.vn | FACT |
| Brand since | Footer and JSON-LD use 2020 | FACT in code; legal founding date UNVERIFIED |
| Positioning | Handcrafted flower studio; “Flowers speak the language of love” | FACT from storefront copy |
| Visual identity | Burnt orange / citrus brand bar, cream catalog surfaces | FACT from UI rules |
| Named founders | Not documented as founders | UNKNOWN |
| Studio label | “Thu Tinh” appears as studio product-type source in comments | FACT that the string exists; role UNKNOWN |

## Studios

| City | Address (public) | Notes |
| --- | --- | --- |
| Da Lat | 27T Thi Sach Street, Cam Ly, Da Lat, Lam Dong | Registered HKD address in `legal-seller.ts` |
| Da Nang | 53 Luong Nhu Hoc, Hoa Cuong, Da Nang | Operating studio in current contacts |

Public phones are studio contact numbers in `src/lib/studio-contacts.ts`. They are business contact details, not customer data.

Journal copy `scripts/data/journal-v3/from-da-lat-to-da-nang.en.md` describes expansion from Da Lat to Da Nang and states: “This is not a franchise story.” Whether that post is currently published in the live DB is UNVERIFIED.

## Segments and models

| Segment | Evidence | Status |
| --- | --- | --- |
| B2C delivery and pickup | Shop, checkout, delivery page | LIVE_VERIFIED pages |
| Overseas senders | WhatsApp overseas; five locales | FACT in copy |
| Hotels | `/[locale]/hotels` reception handover | IMPLEMENTED; named contracts UNKNOWN |
| Weddings and events | `/[locale]/weddings` inquiry | IMPLEMENTED |
| Workshops | Public workshops + admin | LIVE_VERIFIED list page 200 |
| Corporate / B2B contracts | Hotels & Business nav + local admin B2B V1/V2 (contacts/campaigns; SMTP off) | PARTIALLY_IMPLEMENTED; contracts / V3 CRM deferred — see `docs/b2b.md` |
| Franchise | Explicitly not the documented model | FACT in journal copy |
| Partner add-ons | Spa, hotel night, car rental slugs exist but hidden unless `STOREFRONT_SELL_GIFT_ADDONS=1` | DISABLED on storefront by default |

## Revenue streams visible in software

1. Catalog products (bouquets, baskets, stands, Christmas trees).
2. Add-ons, especially handwritten card.
3. Delivery fees (customer fee; Grab actual cost tracked separately in admin).
4. Workshop package prices.
5. Custom bouquet inquiries (quoted, not cart checkout).
6. Partner voucher commissions exist in the data model; storefront gift add-ons are hidden by default.

Product cost, margin, waste, and supplier purchasing are not modeled as a finance system. UNKNOWN beyond `DeliveryBooking.actualCost`.

## Competitive advantages documented in product behavior

- Two-city studio fulfilment with shared network prices.
- Handcrafted positioning and studio photography.
- Prepaid VietQR before production.
- Multilingual storefront.
- Studio order tools for phone/Zalo intake.

These are product facts, not market research.

## Current priorities evidenced by recent merges

- Pricing integrity (ONE PRICE, promotions, delivery authority) completed 2026-12-11.
- Admin compactness and order operations.
- SEO / Merchant / reviews.
- Mobile account access and guest vs member checkout (#333).
- Shop intro wrap (#334).

Long-term strategy beyond two studios, TNHH conversion, and payment expansion is not founder-approved in repository documents. Treat later roadmap items as PROPOSAL.

## Founder-approved decisions visible in shipped work

- ONE BRAND — ONE PRICE across Da Lat and Da Nang.
- City rows control availability only.
- Simple timed percent promotions, no stacking, no coupons in that roadmap.
- Delivery fee is server-authoritative.
- Guest checkout remains available.
- Online checkout is prepaid VietQR; cash/COD not offered on the website.
- Do not present TNHH Sisters Flowers as the legal seller until registered.
- Staff emails follow locale rules documented in i18n rules; implementation uses Vietnamese for Vietnamese customers and English otherwise.

Unresolved decisions are listed in file 21.
