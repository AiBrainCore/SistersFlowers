# GPT upload 05 — pricing and payments
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 07_PRICING_MASTER_AUDIT.md -->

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
| Merchant TSV | Network price only; no sale_price column |
| Local inventory | Network `priceVnd`, not sale price |
| PDP JSON-LD Offer | List/display price after promotion percent |
| Homepage JSON-LD Offer | Uses `product.price` after promotion stamp, without applying the discount |
| Shop bot | Uses `product.price` |

## Promotion winner

Specificity: product links +300, category +200, city +100. Higher specificity wins, then higher percent. `percentOff` is 1–70. Discount rounds to nearest 1,000 VND. Was-price is the computed network amount, not a stored compare-at column.

## PR #317

#317 attempted a city Sale scrub. It was closed as obsolete/harmful after ONE PRICE and the column drop, because it would write columns that no longer exist. Do not revive it.

## Parity gaps

1. Homepage structured data may advertise undiscounted list price while cards show a promotion.
2. Merchant TSV omits sale price.
3. Local inventory uses network price, not sale price.
4. SEO Offer shipping band uses default delivery config (30,000–60,000), not per-city settings.
5. Storefront copy still says a city “has its own prices and availability” in at least English messages — documentation/copy conflict, not the pricing engine.
6. Custom bouquet and studio orders are intentionally outside network reprice.

## Cache

Promotion changes bump `shop-promotions` and `shop-catalog`. Product saves bump catalog tags with immediate expiry.

## What not to do

Do not reintroduce city sell prices, Regular/Sale dual columns, client-trusted delivery fees, or coupon stacking without a new approved roadmap.


---

<!-- source: 08_PAYMENTS_AND_FINANCE.md -->

# 08 — Payments and Finance

Distinguish implemented, configured, enabled, and live-verified.

## Live observation — 2026-12-12

`GET /api/payments/methods?city=dalat` and `city=danang`:

| Method | selectable | comingSoon |
| --- | --- | --- |
| vietqr | true | false |
| payos | false | true |
| momo | false | true |
| zalopay | false | true |
| card | false | true |
| paypal | false | true |
| cash_pickup | false | false |
| cod | false | false |
| whatsapp | false | false |

VietQR selectable implies an active verified receiving account resolved for both cities at probe time. **LIVE_VERIFIED** for selectability only. A real bank transfer and staff confirmation were **not** executed. Settlement is therefore UNVERIFIED.

## Rails

| Rail | Implemented | Configured | Enabled live | Notes |
| --- | --- | --- | --- | --- |
| VietQR | Yes | Account verification inferred from selectable=true | Yes, selectable | QR via img.vietqr.io; staff confirms payment. No bank webhook. |
| payOS | Scaffold | UNKNOWN in production; unset in this VM | No | `createPayosPaymentLink` returns not activated; signature verify returns false |
| MoMo | Stub; customers may scan VietQR with MoMo app | No merchant adapter | No | coming soon |
| ZaloPay | Stub | No | No | coming soon |
| Cards | Stub | No | No | coming soon |
| PayPal | Stub | No | No | coming soon |
| Cash pickup | Studio recording yes | n/a | Online disabled | Checkout rejects |
| COD | Studio recording yes | n/a | Online disabled | Checkout rejects |
| Deposits | Studio yes; online shop charges full amount | n/a | Studio path | `depositAmount`, `OrderPayment.kind=deposit` |
| Refunds | `paymentStatus` can be `refunded` | Process UNKNOWN | UNVERIFIED | No dedicated refund provider flow found |
| WhatsApp | Chat only | n/a | Not a payment | |

## Payment intent flow

1. Checkout submit reprices server-side.
2. `createPaymentIntentForOrder` requires a selectable method.
3. VietQR intent is pending, expires in 24 hours, idempotency key `order:{id}:method:{method}:amt:{amount}:v1`.
4. Guest pays using QR on `/order/pay/[token]`.
5. Staff `confirmShopPaymentAction` marks intent paid, order paid, writes `OrderPayment`, advances status.
6. Guests do not self-report payment.

## Webhook security

Only payment webhook: `POST /api/payments/payos/webhook`. Unconfigured returns 503. Configured path currently fails signature check. Success stub does not mark intents paid. Fail-closed is safer than accepting unsigned events, but payOS cannot go live without implementing verification and activation.

## Reconciliation and reporting

- Admin report and CSV for managers.
- Paid revenue summary counts `paid` and `deposit`.
- Delivery margin uses customer fee versus `DeliveryBooking.actualCost` when recorded.
- Query window is newest orders, capped (implementation notes up to 2000).
- Product cost and gross margin: MISSING.
- Bank statement import: MISSING.
- E-invoice: MISSING. Receipt helper sets `isLegalEInvoice: false`.

## Financial architecture gaps

- No product cost ledger.
- No supplier purchasing module.
- No tax report.
- No automated reconciliation against bank credits.
- Activation checklist in `docs/SF_PAYMENTS_V1_ACTIVATION_CHECKLIST.md` still shows unchecked items; live selectability suggests VietQR account setup progressed after that document, but checklist was not updated. Treat checklist as stale.

## Business rules

Online checkout is prepaid. Payment policy says website receipts are not VAT e-invoices. Seller account name on VietQR is the household business receiving account.
