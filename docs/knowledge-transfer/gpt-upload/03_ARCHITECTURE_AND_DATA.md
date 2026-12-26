# GPT upload 03 — architecture and data
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 04_TECHNICAL_ARCHITECTURE.md -->

# 04 — Technical Architecture

Audited tree: `c340624` on 2026-12-12.

## Stack — FACT from package.json / lockfile

| Layer | Version |
| --- | --- |
| Next.js | 16.4.5 |
| React / react-dom | 19.2.8 |
| TypeScript | 5.9.3 |
| Prisma / @prisma/client | 5.22.0 |
| Tailwind CSS | 4.3.3 |
| @supabase/supabase-js | 2.119.0 |
| @supabase/ssr | 0.12.7 |
| Node | UNKNOWN exact production version; deploy uses system Node on VPS |

Other runtime libraries: nodemailer, sharp, pdf-lib, qrcode, web-push, TipTap, DOMPurify, @google/model-viewer.

`package.json` build:

`prisma generate && prisma migrate deploy && (prisma db seed || echo warning) && next build --webpack`

Seed failure no longer aborts the build after hotfix #331.

## Application shape

- App Router under `src/app`.
- Locale prefix routes: `/vi`, `/en`, `/ru`, `/ko`, `/zh`.
- `src/middleware.ts` handles locale redirect/cookie, markdown homepage, legacy shop style rewrite, duplicate slug 308s, city cookie, and Supabase session refresh on admin/api/auth/account/checkout paths. Feeds skip locale prefixing.
- Server Components plus client components. Mutations use Server Actions (72 exports) and a smaller set of Route Handlers (28).
- Prisma client in `src/lib/db.ts` talks to Postgres via `DATABASE_URL` (pooler) and `DIRECT_URL`.
- Catalog images and uploads use Supabase Storage bucket `catalog` (public read URLs).

## Frontend

Storefront UI components in `src/components`. Admin UI in `src/components/admin` and `src/app/admin`. Cart state: `src/context/cart-context.tsx` (client cart). City: `src/context/location-context.tsx`.

## Backend responsibilities

| Concern | Location |
| --- | --- |
| Order submit / inquiry | `src/app/actions/orders.ts` |
| Checkout reprice | `src/lib/payments/pricing.ts` |
| Delivery fee | `src/lib/checkout-delivery.ts` |
| Network price | `src/lib/network-pricing.ts` |
| Promotions | `src/lib/promotions.ts` + `promotions-core.ts` |
| Customer auth | `src/app/actions/auth.ts`, Supabase Auth |
| Staff auth | `src/lib/admin-auth.ts`, cookie `sf_admin` |
| Mail | `src/lib/mail/*` |
| Payments | `src/lib/payments/*` |

## AuthN / AuthZ

- Customers: Supabase email/password, optional Google OAuth, Zalo OAuth routes. Guest checkout does not require login. Session helper: `src/lib/customer-session.ts`.
- Staff: email + scrypt password hash, HMAC-signed cookie, roles `viewer < florist < manager < owner`, city scope `danang | dalat | both`.
- Legacy shared admin password remains only as bootstrap of the first owner (`@deprecated`).

## Caching

`src/lib/shop-cache.ts` defines tags: `shop-catalog`, `shop-categories`, `shop-attrs`, `shop-promotions`. Admin writes call `revalidateTag(..., { expire: 0 })`. Active promotions cached about 60 seconds via `unstable_cache`.

Client components must import promotion math from `promotions-core.ts`, not `promotions.ts`, because the latter pulls `next/cache`. This caused the post-#331 build failure.

## Background work

- VPS cron every 3 minutes runs `scripts/deploy-production.sh` (from `scripts/enable-autodeploy.sh`).
- `POST /api/deploy` starts a force rebuild when Bearer `DEPLOY_SECRET` matches.
- `GET/POST /api/cron/google-reviews` and `/api/cron/notifications` require `CRON_SECRET`.
- Notification outbox processor: `src/lib/payments/outbox-process.ts`. Whether production cron actually invokes it is UNVERIFIED beyond route existence.

## Environment

Secrets belong in gitignored `secrets/` and server `.env`. Examples exist; values are not documented here. Deploy script also loads VAPID from `.env`.

## Deployment architecture

```
GitHub main
  -> VPS cron / webhook
  -> git fetch + reset
  -> npm ci, prisma generate, migrate deploy, seed, next build into .next.new
  -> systemctl stop sisters-flowers
  -> swap .next
  -> systemctl start
  -> nginx serves HTTPS and static assets
```

App path documented as `/var/www/sisters-flowers`. Service: `sisters-flowers.service`, `next start -p 3000 -H 127.0.0.1`. Reverse proxy: nginx/1.18.0 (Ubuntu), observed in response headers.

## Diagram

```mermaid
flowchart LR
  Browser --> Nginx
  Nginx --> NextApp
  NextApp --> Prisma
  Prisma --> SupabasePG[(Supabase Postgres SG)]
  NextApp --> Storage[(Supabase Storage catalog)]
  NextApp --> SMTP[P.A Vietnam SMTP]
  NextApp --> VietQR[img.vietqr.io]
  Staff --> Admin
  Admin --> Prisma
  Google --> Feeds[/feeds/google-merchant]
```

## Performance and scale

- Single VPS is a single point of failure.
- Build uses a sidecar `.next.new` so the live build keeps serving until swap.
- Sitemap is about 3 MB and took ~8s in this audit probe.
- Merchant XML is about 1.3 MB.
- No horizontal scaling or CDN configuration was found in repo. UNKNOWN if Cloudflare or similar sits in front; DNS A record points at `45.117.171.54`.

## Technical debt

- Deprecated city-price helper names remain but return network prices.
- `docs/catalog-ai.md` still describes Grand size prices and city prices.
- README still describes Hostinger and EN/VI.
- Bulk pricing actions are stubs.
- Four test files are not included in `npm test`.
- `OrderItem.size` comment still mentions `grand`.
- `sizeNoteGrandEn/Vi` remain after `priceGrand` drop.

## Module dependency (pricing path)

Catalog read → network list price → optional promotion overlay → card/PDP display.  
Cart stores client prices as hints.  
Checkout submit → server reprice + city availability → server delivery fee → payment intent amount from server total.  
Historical `OrderItem.price` is a snapshot.


---

<!-- source: 06_DATABASE_AND_DATA_MODEL.md -->

# 06 — Database and Data Model

**Provider:** PostgreSQL on Supabase. Documented active project region: Singapore `ap-southeast-1`. Earlier Mumbai project documented as retired/to be paused after cutover. Live project metadata was not queried (no DB credentials in this environment; Supabase MCP was not used).

**Models:** 47. **Enums:** 0 (status fields are strings). **Active migrations:** 34. **SQLite archive folders:** 7.

## Model catalog

| Model | Role |
| --- | --- |
| Product | Catalog item; network prices `price`, `priceSm`, `priceMd`, `priceLg` |
| ProductVote | Guest likes and 1–5 stars |
| GoogleMerchantSetting | Feed singleton settings |
| CatalogAttribute | Flower/color/style/arrangement taxonomy |
| ProductAttribute | Product-attribute link |
| ProductAnalysis | Cached vision analysis |
| CatalogEnrichmentJob | AI batch job progress |
| Category | Occasion categories |
| ProductCategory | Product-category link |
| Promotion | Timed percent campaign |
| PromotionProduct | Promotion product scope |
| Customer | Storefront customer |
| Order | Shop, studio, and workshop orders |
| OrderMedia | Order photos |
| OrderStatusHistory | Status audit |
| OrderPayment | Deposit/full/COD/adjustment records |
| OrderItem | Line snapshot including price and size |
| FulfillmentChecklist | Prep checklist |
| Inquiry | Wedding/hotel/custom inquiries |
| DeliverySettings | Per-city fee ladder |
| BuilderSettings | Custom bouquet catalog JSON |
| DeliveryZone | City zones, quoteOnly |
| Addon | Extras and partner items |
| City | danang / dalat network cities |
| Branch | Studio branch under a city |
| PaymentAccount | Receiving bank account |
| PaymentMethodSetting | Method enable flags |
| PaymentIntent | Payment request per order |
| DeliveryBooking | Manual courier booking and actual cost |
| NotificationOutbox | Outbound notification queue |
| ProductCityAvailability | `available` only |
| JournalPost | Journal content, five locales |
| JournalPostRevision | Journal snapshots |
| EmailDeliveryLog | Mail send log |
| EmailSuppression | Unsubscribe / suppression |
| CardPrintProfile | Printer calibration |
| Workshop | Workshop event |
| WorkshopSlugRedirect | Old workshop slugs |
| WorkshopPartner | Workshop partners |
| WorkshopMedia | Workshop images/PDFs |
| WorkshopSession | Dated sessions and capacity |
| WorkshopPackage | Package price and inclusions |
| WorkshopRegistration | Guest registration |
| GooglePlaceSnapshot | Cached Google review snapshots |
| StaffUser | Staff accounts |
| StaffAuditLog | Staff action log |
| StaffPushSubscription | Web Push endpoints |

## Pricing columns after Phase 4B

Dropped from Product: `priceGrand`, `compareAtPrice`, `compareAtSm`, `compareAtMd`, `compareAtLg`, `compareAtGrand`.

Dropped from ProductCityAvailability: `priceOverride`, `priceSm`, `priceMd`, `priceLg`, `priceGrand`.

Migration: `prisma/migrations/20261211120000_drop_legacy_price_columns`.

Production application of this migration is **INFERENCE**: deploy log during the outage showed migrate had run far enough for the new client to reject dropped fields, and later deploys reported “No pending migrations” before the failed seed. Direct `information_schema` was not queried in this audit.

## Order money

Orders store `subtotal`, `deliveryFee`, `deliveryTotal`, `depositAmount`, `paymentStatus`. Line `OrderItem.price` is the charged snapshot. Later catalog price changes must not rewrite historical orders. Code paths that update historical line prices after catalog edits were not found as a bulk rewrite; this remains a design invariant.

## Relationships of note

- Product 1—* ProductCityAvailability, ProductCategory, ProductAttribute, ProductVote, PromotionProduct; 1—0..1 ProductAnalysis.
- Order belongs to optional Branch and Customer; has items, payments, intents, optional delivery booking and checklist.
- WorkshopRegistration may link to an Order.
- StaffUser has push subscriptions. StaffAuditLog stores a staff identity snapshot without a required FK.

## Storage

Bucket name in code: `catalog`. Paths include catalog images, `journal/`, `studio-orders/`, `workshops/`.

## RLS

No RLS policies were found in Prisma migrations or docs. Access control is application-level. Database role privileges: UNKNOWN.

## Data not exported

No row dumps, customer records, or credentials are included.
