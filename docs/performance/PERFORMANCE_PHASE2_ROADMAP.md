# Sisters Flowers — Performance Phase 2 roadmap

**Status:** Phase 2.0 audit complete. **Stop for founder approval.**  
**Do not implement until approved.**  
**Base SHA:** `8a662e6`.  
**Constraints that stay in force:** no production change in this phase; no merge; no deploy; no migration; no credential or customer-data exposure; no auth weakening; no shared cache of private admin or customer data; ONE BRAND — ONE PRICE; server-authoritative checkout pricing; payment integrity and historical order snapshots; five locales and SEO; existing visual identity.

Redis, a new CDN product, extra servers, and a framework change are **not** in this roadmap. The measured gaps do not require them.

## Approval gate

Founder approval is required before any of the following:

1. nginx compression or other VPS config
2. application code changes
3. a read-only staff login for admin timings
4. a read-only production `EXPLAIN` / pool-flag check
5. any later database index migration

Phase 2.0 itself changed only these audit documents.

## Recommended order

Work in this order so later measurements are not confused with the compression gap.

### Wave A — Measure-safe production config (after approval)

**A1. Compress text assets (B1)**  
Enable gzip for JS, CSS, JSON, SVG, and XML on nginx. Confirm brotli only if the module is already present. Leave woff2/AVIF/WebP alone.  
**Why first:** largest measured transfer waste; no pricing or auth logic.  
**Done when:** the four probe URLs in B1 return `Content-Encoding: gzip`, Lighthouse compression audit passes, shop/home still render.

**A2. Optional read-only admin and DB measurement (B15–B18, B20)**  
With founder-provided session or SSH, record authenticated admin TTFB, nav time, query counts, `EXPLAIN` for order calendar queries, and pool flags. Do not dump customer rows into git.  
**Done when:** admin bottlenecks can be re-ranked with timings.

### Wave B — Hot-path application fixes (after approval)

**B1. Stop write-on-read for payment methods (B3)**  
Read settings; seed only on bootstrap/admin. Keep selectable-method rules.  
**Done when:** `/api/payments/methods` warm TTFB is near other `/api` reads, and checkout still offers the same methods.

**B2. Stop delivery-settings upsert on read (B7)**  
`findUnique` + defaults.  
**Done when:** checkout/delivery/admin delivery still show the same fees.

**B3. Classic home uses cached lean catalog (B4)**  
**Done when:** `/vi/classic` warm TTFB is in the homepage band and featured cards match current visibility.

**B4. SQL price filter and price sort (B5)**  
Remove the leftover city-price memory path. Keep city stock hiding. Keep ONE PRICE.  
**Done when:** price sort/filter no longer load 578 rows in Node, and result counts match today.

**B5. Batch checkout reprice (B8)**  
Two `findMany`s, same server price rules and order snapshots.  
**Done when:** pricing tests pass and a multi-item cart submits with identical totals.

**B6. Merchant feed cache + settings read (B6)**  
After compression. Short TTL, invalidate on catalog/promo/stock writes.  
**Done when:** repeat feed TTFB drops and item prices still match the storefront.

### Wave C — Front-end experience (after A1 remeasure)

**C1. Remeasure Lighthouse home, shop, PDP**  
If PDP LCP is still poor, add gallery preload (B9).  
**C2. Fix shop CLS 0.166 (B10)**  
**C3. Slice dictionaries for client islands (B11)**  
**C4. Cache shop type chips; pass city id into promotions (B12)**  
**C5. Narrow vote invalidation (B13); bump addon tag (B14)**

Do not start HTML Full Route Cache until Wave A/B numbers are in. Caching public HTML is the highest correctness risk (city, votes, locale).

### Wave D — Admin, only after authenticated measurement

**D1. Admin shell in layout; nav prefetch off (B15)**  
**D2. SQL dashboard/report aggregates (B16)**  
**D3. Paginate admin products/inquiries; optimize thumbs (B17)**  
**D4. Index only if EXPLAIN shows a scan (B18)** — migration, separate approval.  
**D5. Align pool-limit docs after reading live flags (B20)**

Florist rules stay: city-scoped work board, no financial KPIs, no Inquiries.

### Wave E — Later, only if still needed

- Sitemap lean select (B19)
- Public HTML cache split (B2), with private routes remaining `no-store`
- Search index or SQL accent search, if memory search is still slow after B5

## Out of scope unless new evidence appears

- Redis or another shared cache service
- Replacing Next.js, Prisma, or Supabase
- CDN purchase
- Shared cache of admin HTML or customer account HTML
- City-specific prices
- Client-trusted checkout totals
- Dropping RU/KO/ZH to save bytes

## Success checks after each approved wave

Re-run the Phase 2.0 public matrix and Lighthouse on `/vi`, `/vi/shop`, and one PDP. Compare with `PERFORMANCE_BASELINE.json`.

Minimum public targets for a later phase, not a promise:

- Static JS/CSS/XML compressed
- `/api/payments/methods` warm TTFB well below 3 s
- `/vi/classic` warm TTFB near other marketing pages
- Shop price sort/filter cold TTFB near default shop
- Mobile shop CLS ≤ 0.1
- PDP mobile LCP remeasured after compression

Authenticated admin targets wait for Wave A2 numbers.

## Regression pack

Every implementation wave must keep:

- Five locale storefront and admin strings
- Locale prefixes and SEO metadata
- Server reprice and VietQR/payment method policy
- Order line snapshots
- City stock visibility without city prices
- Staff role and city isolation
- Guest checkout
- Existing image optimizer and visual layout

## Stop

Phase 2.0 ends here. No Wave A–E work starts until the founder approves the next step.
