# Sisters Flowers — Complete Pricing Audit (for GPT / future agents)

**Status: DONE** · Merged to `main` 2026-12-11 (Asia/Saigon)  
**Goal:** ONE BRAND — ONE PRICE across Da Lat + Da Nang, with timed % Promotions and server-trusted delivery fees.

Use this document as the source of truth when continuing pricing work. Do **not** reintroduce city price overrides, dual Regular/Sale columns, coupons, or client-trusted `deliveryFee`.

---

## Verdict

| Question | Answer |
| --- | --- |
| Planned phases left? | **No** — Phases 2–7 of Complete Pricing are implemented and merged. |
| Safe to treat as finished? | **Yes** for the roadmap scope below. Remaining open PRs (#252, #168) are **unrelated** ops/scripts. |
| What must never regress? | Network-only product sell; city = availability only; promo overlay (no stack); server delivery fee. |

---

## North-star rules (invariants)

1. **Authoritative product money** lives only on `Product`: `price`, `priceSm`, `priceMd`, `priceLg`.
2. **`ProductCityAvailability`** has only `available: boolean` — hide/show per city. No price fields.
3. **Promotions** are a timed **% off overlay** on network price. One winner. No stacking. No coupons.
4. **Checkout** re-prices lines and delivery on the server. Client amounts are hints; mismatch → confirm / reject (`price_adjusted` / `delivery_fee_adjusted`).
5. **Historical orders** keep their stored line/delivery amounts — never rewrite past orders when network prices change.
6. **Google Merchant** uses network price + optional `<g:sale_price>` from the active promo for the feed city.

---

## Phase map (what we planned vs what shipped)

| Phase | Intent | PR(s) | Result |
| --- | --- | --- | --- |
| **2** | Read-only live DB audit: network vs city mismatches | #322, #323 | `scripts/audit-network-prices.mjs` (+ Mac env load) |
| **3** | Code: ignore city overrides; admin one price ladder; checkout no invent | #318 | `src/lib/network-pricing.ts` + shop/admin/checkout wired |
| **4** | Ignore legacy `compareAt*` / dual Sale UI; cleanup script | #325 | Code ignores dead columns; `scripts/cleanup-legacy-pricing.mjs` |
| **4B** | **DROP** dead columns from Postgres + Prisma | #328 | Migration `20261211120000_drop_legacy_price_columns` |
| **5** | Server-authoritative `deliveryFee` | #326 | `resolveCheckoutDelivery` + `delivery_fee_adjusted` |
| **6** | Simple timed % Promotions | #327 | `Promotion` / `PromotionProduct` + admin + feed + checkout |
| **7** | Acceptance unit locks | #329 | `src/lib/pricing-acceptance.test.ts` |

Related catalog hygiene (not numbered phases, same week): visual-dupe keep-base + redirects (#315), hard-delete script (#324). City Sale scrub PR **#317 closed** — superseded / would write dropped columns.

---

## Schema (current)

### `Product` (money)

- `price` — list/sort (min offered size or fixed).
- `priceSm` / `priceMd` / `priceLg` — ladder for sized types (`bouquet`, etc.).
- **Removed:** `priceGrand`, `compareAtPrice`, `compareAtSm|Md|Lg|Grand`.

### `ProductCityAvailability`

- `available` only.
- **Removed:** `priceOverride`, `priceSm|Md|Lg|Grand`.

### `Promotion` + `PromotionProduct` (new)

- `percentOff` 1–70, `startsAt` / `endsAt` (Asia/Saigon day bounds in admin), `active`.
- Optional scopes: `cityId`, `categoryId`, product links via `PromotionProduct`.
- Empty product list + null category/city = network-wide (still subject to other null filters).

Migrations:

- `prisma/migrations/20261211110000_promotions/`
- `prisma/migrations/20261211120000_drop_legacy_price_columns/`

---

## Code map (where truth lives)

| Concern | Module | Notes |
| --- | --- | --- |
| Network list / sell | `src/lib/network-pricing.ts` | `getNetworkListPrice`, `getNetworkSellPrice` — sized products need a real size; **no** fallback invent |
| Size ladder helpers | `src/lib/product-sizes.ts` | `roundVnd`, `isOnSale`, ladder detection |
| Promo math + pick | `src/lib/promotions.ts` | Specificity: product (300) > category (200) > city (100); then higher % |
| Stamp catalog cards | `src/lib/attach-promotions.ts` | `promoPercentOff` for UI |
| Checkout line reprice | `src/lib/payments/pricing.ts` | Network sell → winning promo → charge |
| Delivery authority | `src/lib/checkout-delivery.ts` | City settings + zone/km; never trust client fee |
| Merchant feed | `src/lib/google-merchant/feed.ts` | Network + optional sale_price |
| Admin promotions UI | `src/app/admin/promotions/` | CRUD; manager+ role |
| Legacy bulk dual pricing | `src/lib/bulk-pricing.ts` | Stub / retired |
| Acceptance locks | `src/lib/pricing-acceptance.test.ts` | Phase 7 invariants |
| Unit tests | `network-pricing.test.ts`, `promotions.test.ts`, `payments/pricing.test.ts` | |

### Winner rule (promotions)

```
matches = active promos whose city/category/product filters fit the line
sort by specificity DESC, then percentOff DESC
take first → applyPercentOff(networkPrice, percentOff)
compareAt (was-price) = network; sale = discounted (roundVnd; min 1k VND step if % rounds away)
```

### Delivery mismatch

- Server resolves fee from fulfillment + city + zone/km.
- If client fee ≠ server fee → `delivery_fee_adjusted` (same UX pattern as stale product prices).

---

## Admin / ops behavior

- **Edit product:** one network price (or S/M/L). Per-city **Sell** toggles only.
- **`/admin/promotions`:** create timed % campaigns; optional city / category / product scope.
- **Do not** merge or revive #317 (City Sale scrub writing compareAt / city overrides).
- Scripts (optional ops):
  - `scripts/audit-network-prices.mjs` — read-only mismatch report
  - `scripts/cleanup-legacy-pricing.mjs` — Phase 4 cleanup helper (pre-drop era)
  - `scripts/wipe-test-orders.mjs` — already on `main` (#253 closed as duplicate)

---

## Explicit non-goals (still out of scope)

| Idea | Status |
| --- | --- |
| Coupons / promo codes | Not built — do not add without a new roadmap |
| Stacking multiple % | Forbidden by design |
| Per-city sell prices | Removed permanently |
| Client-trusted deliveryFee | Forbidden |
| Rewriting historical order money | Forbidden |
| Complex A/B or loyalty pricing | Not in Complete Pricing |

---

## Closed / obsolete PRs (do not reopen for pricing)

| PR | Why closed |
| --- | --- |
| #317 | City Sale scrub — superseded by ONE PRICE + column drop |
| #300 | Order pay 3-col layout — superseded by denser order UI #298–#301 |
| #253 | Wipe test orders — already on `main` |

Still open, **not** Complete Pricing:

- **#252** — fill-blurbs env order (`secrets/supabase.env`)
- **#168** — `ENRICH_ONLY_NEW` for catalog AI (needs rebase; conflicts with `main`)

---

## Acceptance checklist (Phase 7 + manual)

**Automated (`npm test` includes):**

- [x] Sized product: sell requires size; list = min offered size
- [x] Promo % → was-price strikethrough math
- [x] No stack: product-scoped promo beats higher network %
- [x] Delivery fee mismatch detection

**Manual smoke (ops):**

- [ ] Da Lat + Da Nang same network catalog price for same SKU
- [ ] City Sell off → product hidden in that city
- [ ] Active `/admin/promotions` → card/PDP sale badge + checkout charge
- [ ] Tampered client delivery fee → confirm / adjusted path
- [ ] Old orders’ totals unchanged after price edits

---

## Guidance for the next GPT / agent session

1. Read this file + `src/lib/network-pricing.ts` + `src/lib/promotions.ts` + `src/lib/checkout-delivery.ts` before proposing pricing changes.
2. Prefer extending Promotions (scope / calendar / admin UX) over inventing a second price system.
3. Any schema change that re-adds city money columns is a **regression** unless product explicitly reopens a new roadmap.
4. Keep five locales (`vi/en/ru/ko/zh`) for any new customer/admin strings.
5. Stack is Prisma + Supabase Postgres; credentials stay in gitignored `secrets/` / server env.

---

## Quick commit index (`main`)

```
#329  Phase 7 acceptance unit locks
#328  Phase 4B DROP legacy price columns
#327  Phase 6 Promotions
#326  Phase 5 server deliveryFee
#325  Phase 4 ignore compareAt + cleanup script
#318  Phase 3 ONE BRAND — ONE PRICE
#322/#323  Phase 2 audit scripts
```

*End of Complete Pricing audit.*
