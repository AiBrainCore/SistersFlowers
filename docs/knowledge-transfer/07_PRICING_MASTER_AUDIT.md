# 07 — Pricing Master Audit

**Architecture name:** ONE BRAND — ONE PRICE, with local/timed promotions.  
**Roadmap status:** Phases 2–7 implemented and merged by 2026-12-11. See `docs/COMPLETE_PRICING_AUDIT.md`.

## Current rules — FACT in code

1. Authoritative product money is on `Product.price`, `priceSm`, `priceMd`, `priceLg`.
2. `ProductCityAvailability` has only `available`.
3. Promotions are a timed percent overlay. One winner. No stacking. No coupons.
4. Checkout reprices lines and delivery on the server.
5. Historical orders keep stored amounts.
6. Merchant XML uses network price and optional `sale_price` from the active promotion.

## Verification answers

| Question | Answer | Status |
| --- | --- | --- |
| City price overrides still used? | No. Helpers return network list price; columns dropped. | IMPLEMENTED; production DB not re-queried |
| One-price migration implemented? | Yes, #318 then column drop #328 | DEPLOYED_UNVERIFIED at SQL level; app is live |
| Legacy DB fields remain? | Removed from schema. `sizeNoteGrand*` text fields remain. | FACT in schema |
| Local promotions implemented? | Yes, #327. Optional city/category/product scope. | DEPLOYED_UNVERIFIED behavior |
| Delivery fees server-authoritative? | Yes, #326. Client mismatch returns `delivery_fee_adjusted`. | DEPLOYED_UNVERIFIED |
| Consistent across surfaces? | Mostly. Gaps listed below. | PARTIALLY consistent |
| Production data migrated? | Column drop is a schema migration, not a price rewrite. Live price values not audited. | UNKNOWN values |
| Historical orders protected? | Snapshots stored on Order/OrderItem. No rewrite job found. | FACT in design; not proven by DB sample |

## Price sources

| Surface | Source |
| --- | --- |
| Shop card list | Network list price, then promotion percent |
| PDP sell price | `getNetworkSellPrice` for selected size, then promotion |
| Sized products | bouquet and christmas-tree use S/M/L ladder |
| Baskets and stands | Fixed `Product.price` |
| Addons | `Addon.price`; promotions not applied |
| Custom bouquet | Builder catalog JSON / defaults; inquiry quote, not checkout reprice |
| Workshops | `WorkshopPackage.priceVnd` if `priceConfirmed` |
| Studio orders | Staff-entered line prices and delivery fee |
| Delivery | City `DeliverySettings` + zone/km; pickup fee 0; quote-only when beyond rules |
| Merchant XML | Network price; sale price when promotion applies |
| Merchant TSV | Network price; sale price and effective dates when promotion applies |
| Local inventory | Network `priceVnd`; city-specific sale price and effective dates when promotion applies |
| PDP JSON-LD Offer | List/display price after promotion percent |
| Homepage JSON-LD Offer | Uses `product.price` after promotion stamp, without applying the discount |
| Shop bot | Uses `product.price` |

## Promotion winner

Specificity: product links +300, category +200, city +100. Higher specificity wins, then higher percent. `percentOff` is 1–70. Discount rounds to nearest 1,000 VND. Was-price is the computed network amount, not a stored compare-at column.

## PR #317

#317 attempted a city Sale scrub. It was closed as obsolete/harmful after ONE PRICE and the column drop, because it would write columns that no longer exist. Do not revive it.

## Parity gaps

1. Homepage structured data may advertise undiscounted list price while cards show a promotion.
2. Resolved: Merchant TSV includes sale price.
3. Resolved: Local inventory includes city-specific sale price.
4. SEO Offer shipping band uses default delivery config (30,000–60,000), not per-city settings.
5. Storefront copy still says a city “has its own prices and availability” in at least English messages — documentation/copy conflict, not the pricing engine.
6. Custom bouquet and studio orders are intentionally outside network reprice.

## Cache

Promotion changes bump `shop-promotions` and `shop-catalog`. Product saves bump catalog tags with immediate expiry.

## What not to do

Do not reintroduce city sell prices, Regular/Sale dual columns, client-trusted delivery fees, or coupon stacking without a new approved roadmap.
