# 23 — ChatGPT Master Context: Sisters Flowers

This document is standalone. A new assistant can use it without prior chats. Evidence date: 2026-12-12. Repository `AiBrainCore/SistersFlowers`, main commit `c3406242a41738f7505c818f06860e385124d12d`.

## What Sisters Flowers is

Sisters Flowers is a handcrafted flower studio brand in Vietnam. The public trade name is Sisters Flowers. The current legal seller in application code is **CÔNG TY TNHH SISTERS FLOWERS**, tax / enterprise code **0402369164**, registered HQ 53 Lương Nhữ Hộc, Phường Hòa Cường, Đà Nẵng (certificate 16/12/2026). The former household business Hộ kinh doanh Sister Flower (MST 044192008767) is historical only.

There are two studios:

- Da Lat: 27T Thi Sach Street, Cam Ly, Da Lat, Lam Dong.
- Da Nang: 53 Luong Nhu Hoc, Hoa Cuong, Da Nang.

The website is https://sistersflowers.vn. Brand year shown on the site is 2020. The business sells bouquets, flower baskets, stands, Christmas trees, a handwritten card add-on, workshops, and custom bouquet inquiries. Hotels and weddings are inquiry-led services. The Da Lat to Da Nang expansion is described internally as a studio story, not a franchise.

## How the business operates

Customers browse the catalog, choose Da Lat or Da Nang, add products to a cart, and check out as a guest or as a signed-in customer. Guest checkout must remain available. Online payment is prepaid VietQR. Staff confirm the transfer before fulfilment. Cash and cash-on-delivery are not offered on the website. Studio staff can also create orders for phone, Zalo, or walk-in customers, including deposits and cash recording.

Delivery fees depend on the city and distance. Some zones require a studio quote. Staff book Grab manually and can record the courier’s actual cost separately from the customer fee. Pickup fee is zero.

Workshops have sessions, capacity, and package prices. Registration creates an order. Custom bouquets produce an inquiry quote, not a paid cart order.

Studio staff roles are viewer, florist, manager, and owner, with city scope for Da Nang, Da Lat, or both.

## What the technology does

The application is Next.js 16.4.5 and React 19.2.8, TypeScript, Prisma 5.22, and Supabase Postgres in Singapore. Images and uploads use Supabase Storage bucket `catalog`. Public pages are locale-prefixed: Vietnamese, English, Russian, Korean, and Simplified Chinese. Default locale is Vietnamese.

The storefront includes homepage, shop, product pages, cart, checkout, account, custom builder, assistant, workshops, journal, contact, hotels, weddings, delivery, and policy pages. Admin includes dashboard, orders, products, promotions, payments, delivery, customers, inquiries, addons, vouchers, reports, journal, workshops, staff, builder, and Merchant shopping settings. The legacy long-card printer module has been retired; handwritten cards and vouchers remain.

Production runs on a VPS at DNS address 45.117.171.54, behind nginx, as systemd service `sisters-flowers`. Merges to `main` are pulled by a deploy script. The script builds into a sidecar directory and swaps only after a successful build. On 2026-12-12 the VPS reported the same git SHA as `main`, build ID `ZENSvrSAlX6GPYcCQDmJF`.

## How modules interact

Catalog reads product network prices, hides products unavailable in the active city, and may overlay one active promotion. Cards and product pages show the resulting price. The cart’s displayed prices are not trusted at order time.

Checkout submit recalculates each line from the database, rejects unavailable products and unsellable sizes, applies the winning promotion, then recalculates delivery. If the customer’s displayed product total or delivery fee changed, the server asks for confirmation instead of silently charging a different amount. The payment amount comes from the server total. A VietQR payment intent is created when VietQR is selectable.

Order items store the charged price as a snapshot. Later catalog edits must not rewrite historical orders.

Admin product saves write network prices and city availability only. Promotions are managed at `/admin/promotions`. Payment confirmation is a staff action.

Google Merchant XML uses network price and optional sale price. Some other surfaces are not fully aligned: homepage structured data may omit the promotion discount.

## What is currently live

Public pages for home, shop, checkout, contact, workshops, journal, and custom builder returned HTTP 200 on 2026-12-12. VietQR was selectable for both cities. Other online payment methods were not selectable. Merchant and local inventory feeds returned HTTP 200. Sitemap, robots, and llms.txt returned HTTP 200. Admin login returned HTTP 200. Unauthenticated account redirected.

ONE BRAND — ONE PRICE is the implemented pricing architecture. City price columns were dropped. Promotions and server delivery fees are in the deployed codebase. A production outage on 2026-12-11 made shop and home return HTTP 500 after the column drop because seed code still wrote removed fields and a later build failed on a client import of server cache code. Hotfixes restored the site.

## What remains unfinished

- payOS is a scaffold and is not activated.
- MoMo, ZaloPay, cards, and PayPal are stubs.
- Legal e-invoice integration is missing.
- Household registration certificate fields and the MOIT badge are empty.
- TNHH registration status is unknown.
- Both Da Nang and Da Lat Google Business Profiles are verified, according to the owner on 27 December 2026. Local inventory includes SF-DANANG and SF-DALAT.
- Grab API is intentionally absent.
- Product cost, margin, inventory, and purchasing are not implemented.
- Open PRs: #252 fill-blurbs environment order, #168 enrich only new products, #5 obsolete SQLite setup note.
- Coupon codes were not part of the completed pricing roadmap. The checkout member message mentions discounts and coupons as a reason to register; that is marketing copy, not proof that a coupon engine exists.

## Decisions already made

- One network price for both cities; city rows only show or hide products.
- No stored compare-at sale columns; promotions are timed percentages, one winner, no stacking.
- Delivery fee is calculated on the server.
- Historical order amounts stay as stored.
- Guest checkout stays available.
- VietQR with staff confirmation is the live online payment path.
- Legal identity is CÔNG TY TNHH SISTERS FLOWERS (MST 0402369164) after the 16/12/2026 certificate.
- Manual product content wins over AI enrichment.
- Customer and admin copy must stay aligned across all five locales.
- Do not revive closed PR #317, which would write removed city sale fields.

## What must not change without approval

- Legal seller name, tax display, or Merchant business identity.
- Pricing invariants, including reintroducing city prices.
- Historical order money.
- Production deploys, migrations, or payment activation.
- Claiming company registration that is not confirmed.
- Exporting secrets, bank account numbers, or customer personal data.

## Risks

- Admin secret fallback exists in code; production environment values were not inspected.
- Public deploy health endpoint exposes log tail.
- No application rate limiting was found.
- Order tracking and payment pages rely on secret URL tokens.
- Cron secret may be passed as a query parameter.
- Database row-level security is not defined in the repository.
- Single VPS and manual payment confirmation are operational single points of failure.
- Documentation drift can mislead future work, especially README hosting and language claims, and old city-price descriptions.

## Future plans

Approved shipped work is the pricing, payments V1 VietQR path, staff tools, and current storefront. Later items such as payOS, e-invoice, Grab API, cost tracking, staging, and extra payment rails are proposals unless the founder approves them. Roadmap dates in the audit pack are not commitments.

## Where authoritative information lives

- Pricing truth: `src/lib/network-pricing.ts`, `src/lib/promotions-core.ts`, `src/lib/payments/pricing.ts`, `src/lib/checkout-delivery.ts`, `prisma/schema.prisma`, `docs/COMPLETE_PRICING_AUDIT.md`.
- Legal identity: `src/lib/legal-seller.ts`.
- Studio contacts: `src/lib/studio-contacts.ts`.
- Payments: `src/lib/payments/`.
- Deploy: `scripts/deploy-production.sh`.
- This knowledge pack: `docs/knowledge-transfer/`.

If documents disagree with current code, prefer current code and schema, then confirm with the founder before changing behavior.

## How to continue without rebuilding

Read the relevant module before proposing a replacement. Extend promotions, admin, and checkout rather than creating a second price system. Keep five locales together. Do not run production migrations or payment activation unless explicitly asked. After a merge, production is live only when the VPS SHA matches and the affected flow is checked. Record significant changes using the handover protocol in this knowledge pack.

## Counts from this audit

55 modules, 62 pages, 28 route handlers, 72 server action exports, 47 Prisma models, 34 Postgres migrations, 18 integrations, 3 open pull requests, 416 commits on main.
