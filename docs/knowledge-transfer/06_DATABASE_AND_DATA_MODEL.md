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
| CardPrintProfile | Retired printer calibration; pending migration archives rows in `sf_card_print_archive_20270101` before dropping the public table |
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
| B2bContact | B2B outreach contact book (local branch; not prod-enabled) |
| B2bConsentEvent | Consent audit trail |
| B2bContactInterest | Commercial interests (flowers, print_3d, …) |
| B2bMessage | Individual/campaign send audit |
| B2bCampaign | Campaign shell + fingerprints |
| B2bCampaignRecipient | Queue rows with immutable snapshots + claim/lease |
| B2bSendControl | Singleton emergency stop (default ON) |

B2B migrations (local): `20261216120138_b2b_contacts`, `20261216130000_b2b_v2_campaigns_queue`. See `docs/b2b.md`.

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
