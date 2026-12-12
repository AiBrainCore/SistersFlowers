# GPT upload 02 — executive, business, legal
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 01_EXECUTIVE_SUMMARY.md -->

# 01 — Executive Summary

**Verified:** 2026-12-12 Asia/Saigon  
**main SHA:** `c3406242a41738f7505c818f06860e385124d12d`  
**Production deploy log:** VPS reports the same SHA as current `origin/main`. **FACT**

## What this is

Sisters Flowers is a Vietnamese flower studio business with public studios in **Da Lat** and **Da Nang**, selling handcrafted bouquets, baskets, stands, Christmas trees, add-ons, and workshops through `https://sistersflowers.vn`. The digital system is a Next.js storefront plus studio admin, backed by Prisma and Supabase Postgres in Singapore.

## Current live state

| Area | Status | Evidence |
| --- | --- | --- |
| Public site | LIVE_VERIFIED | `/vi`, `/en/shop`, checkout, contact, workshops, journal, custom returned HTTP 200 on 2026-12-12 |
| Production matches main | LIVE_VERIFIED | `/api/deploy` log: `Already up to date (c3406242a41738f7505c818f06860e385124d12d)` |
| ONE BRAND — ONE PRICE | DEPLOYED_UNVERIFIED for catalog math; schema drop is in repo and deploy runs migrate | Phases #318–#332; `docs/COMPLETE_PRICING_AUDIT.md` |
| Timed % promotions | DEPLOYED_UNVERIFIED | Admin `/admin/promotions`; checkout reprice |
| Server delivery fee | DEPLOYED_UNVERIFIED | `resolveCheckoutDelivery`; `delivery_fee_adjusted` |
| VietQR checkout | LIVE_VERIFIED as selectable | `/api/payments/methods?city=dalat` and `danang`: `vietqr.selectable=true` |
| Other online methods | DISABLED / coming soon | payOS, MoMo, ZaloPay, card, PayPal not selectable |
| Cash / COD online | DISABLED | Not selectable on storefront |
| Guest checkout | LIVE_VERIFIED page loads; order placement not exercised in this audit | Guest remains available |
| Five locales | DEPLOYED_UNVERIFIED completeness | vi/en/ru/ko/zh in `src/i18n/config.ts` |
| Staff RBAC + push | DEPLOYED_UNVERIFIED | Roles viewer/florist/manager/owner; VAPID presence on VPS logged as present during prior deploys |
| Google Merchant feed | LIVE_VERIFIED HTTP 200 | Feed title observed for city `danang` |
| Da Nang local inventory | DISABLED in code | GBP documented as suspended |
| E-invoice | MISSING | Receipts explicitly not legal e-invoices |
| TNHH registration | UNKNOWN / not claimed | Docs say do not rename entity until registered |

## 2026-12-11 outage (resolved)

Phase 4B dropped city price columns. Production build then failed because `scripts/seed-christmas-trees.mjs` still wrote those fields, leaving a stale `.next` that queried dropped columns. Shop and homepage returned HTTP 500. Hotfixes #331 and #332 restored builds. After deploy, shop/home returned 200. **FACT** from deploy log and later probes.

## Highest risks

1. **High** — Public `GET /api/deploy` returns deploy log tail, which can include operational details. No secrets were copied into this pack.
2. **High** — Admin session signing falls back to `ADMIN_SECRET || "dev-secret"` and legacy bootstrap password fallback exists in `src/lib/admin-auth.ts`. Production env values were not inspected. If fallbacks are used in production, this is critical; current production env is UNKNOWN.
3. **High** — No application rate limiting found on login, checkout, voucher check, or workshop registration.
4. **High** — Tracking/pay pages are bearer-token URLs. Token secrecy is the access control.
5. **Medium** — Cron routes accept secret as query string.
6. **Medium** — Supabase RLS is not documented or present in migrations; app uses database URL / service role.
7. **Medium** — Legal registration certificate fields are unset; MOIT badge unset.
8. **Medium** — Da Nang Google Business Profile documented as suspended for missing documents.

## Blockers and open work

- Open PRs: **#252** fill-blurbs env order; **#168** enrich-only-new (conflicts likely); **#5** obsolete SQLite local setup note.
- VietQR live settlement verification (bank credit vs staff confirm) was not observed.
- payOS adapter returns `payos_not_activated`; webhook signature always fails closed.
- Founder decisions listed in `21_OPEN_QUESTIONS_FOR_FOUNDER.md`.

## Counts

| Item | Count |
| --- | --- |
| Discovered business/technical modules | 55 |
| `page.tsx` routes | 62 |
| `route.ts` handlers | 28 |
| Server action exports | 72 |
| Prisma models | 47 |
| Postgres migrations | 34 |
| Integrations registered | 18 |
| Open PRs | 3 |
| Commits on main | 416 |

## What must not change without founder approval

- Legal seller identity and tax display
- ONE PRICE invariants (no city sell prices, no coupon stacking unless a new roadmap is approved)
- Historical order money
- Production deploy, migrations, payment activation
- Claiming TNHH Sisters Flowers before official registration


---

<!-- source: 02_BUSINESS_AND_STRATEGY.md -->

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
| Corporate / B2B contracts | Hotels & Business nav label only | PARTIALLY_IMPLEMENTED; contracts UNKNOWN |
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


---

<!-- source: 03_LEGAL_AND_CORPORATE.md -->

# 03 — Legal and Corporate

Separate verified code facts from proposals. This is not legal advice.

## Current seller identity — FACT in application code

Source: `src/lib/legal-seller.ts`, terms/privacy copy, `seller-disclosure.tsx`.

| Field | Value in code |
| --- | --- |
| Legal name | Hộ kinh doanh Sister Flower |
| English gloss | Household business Sister Flower |
| Entity kind | `household` |
| Trade name | Sisters Flowers |
| Tax code (MST) | `044192008767` |
| Registered address | Da Lat studio address |
| Disclosure basis | Vietnam e-commerce disclosure (Decree 52 / online.gov.vn), as commented in code |
| Registration number / date / issuer | Not filled (`registration` commented out) — UNKNOWN |
| MOIT blue badge | Unset until issued — MISSING |

Terms state the seller identity and that studios in Da Nang and Da Lat fulfil orders under this seller.

## TNHH Sisters Flowers

`docs/google-merchant-feed.md` instructs: do **not** rename the legal entity in code or Merchant verification until **TNHH Sisters Flowers** is officially registered, because inventing the company name creates misrepresentation risk.

Actual registry status of a TNHH: **UNKNOWN**. Do not treat the planned name as current legal status.

## Invoicing and tax

- Website receipts are order confirmations, not VAT e-invoices, unless issued separately. FACT in payment policy copy and `src/lib/payments/receipt.ts` (`isLegalEInvoice: false`).
- Licensed e-invoice provider integration: MISSING / future module in payments audit.
- Bank receiving account name is documented as the household business account. Account numbers are intentionally omitted here.
- Tax filing process, VAT rate application, and accounting system: UNKNOWN.

## Policies present as pages

| Page | Route | Status |
| --- | --- | --- |
| Terms | `/[locale]/terms` | IMPLEMENTED |
| Privacy | `/[locale]/privacy` | IMPLEMENTED |
| Payment policy | `/[locale]/payment-policy` | IMPLEMENTED |
| Return policy | `/[locale]/return-policy` | IMPLEMENTED |
| Delivery | `/[locale]/delivery` | IMPLEMENTED |

Returns copy (English): no returns, exchanges, or refunds once an order is confirmed, with a studio-error remedy for wrong or damaged delivery. FACT from earlier copy review; live page text was not fully quoted in this pass.

Governing law copy: laws of Vietnam; MOIT notification when required.

## Intellectual property

Brand assets live under `public/brand` and `brand/`. Ownership registration of trademarks: UNKNOWN.

## Google verification dependencies

- Merchant verification is documented against the HKD Da Lat identity, not Da Nang as HQ.
- Da Nang GBP is documented as suspended due to missing documents (`local-inventory.ts`, merchant doc).
- Search Console property ownership: UNKNOWN.

## Legal and operational risks

| Risk | Severity | Notes |
| --- | --- | --- |
| Incomplete household registration disclosure | Medium | Certificate fields empty |
| Premature TNHH naming | High if done | Docs already warn |
| Receipts mistaken for e-invoices | Medium | Code labels them non-legal |
| GBP suspension limiting local inventory | Medium | Da Nang store inactive |
| Policy pages not lawyer-reviewed in repo | UNKNOWN | No review record found |

## Historical vs current

Older README describes a Da Lat-only shop. Current legal disclosure covers both studios under the Da Lat HKD. Treat README as outdated for legal geography.
