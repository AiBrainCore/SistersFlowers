# Sisters Flowers — Performance Phase 2.0 audit

**Mode:** read-only. No production change, no migration, no deploy, no merge.  
**Audited tree:** `8a662e62fb4953f2af725a319eccd78d7a685896` (`#398`).  
**Production match:** public `GET /api/deploy` reported the same SHA and build id `aXWbdZgbDOBDh8Yn3vt_g`.  
**Measured:** 2026-12-19, about 15:06–15:20 ICT.  
**Vantage:** Cursor cloud agent VM against `https://sistersflowers.vn`.  
**Companion files:** `PERFORMANCE_BASELINE.json`, `PERFORMANCE_BOTTLENECKS.md`, `PERFORMANCE_PHASE2_ROADMAP.md`.

This audit looks for remaining bottlenecks after the optimizations already in the tree. It does not recommend redoing those.

## 1. How to read the evidence

| Label | Meaning |
| --- | --- |
| **MEASURED** | Observed on the live host or in a Lighthouse lab run during this audit. |
| **CODE** | Read from source, schema, or nginx helper scripts. Not a live timing. |
| **INACCESSIBLE** | Requested metric that this environment could not collect. |
| **INFERENCE** | Reasonable reading of measured + code evidence. Not a direct counter. |

Lab Lighthouse used simulated throttling. It is not field data from Vietnam phones.

Network floor from this VM:

- `robots.txt` (995 bytes, `public, max-age=3600`): TTFB about **0.78–0.85 s**.
- TLS handshake on that probe: about **0.52 s**.
- Storefront HTML TTFB must be read against that floor. A 1.5 s shop TTFB is about 0.7 s above the floor from this vantage.

Sequential probing produced some spikes (shop page 2 warm 7.3 s, PDP warm 4.9 s, classic warm 7–9 s). Isolated remeasure is used where the sequential pass looked contended.

## 2. What was already optimized (do not redo)

These are present on `8a662e6`:

- Storefront `next/image` with AVIF/WebP, quality allowlist, 30-day image cache. Sample shop thumbs returned AVIF at 6–23 KB.
- Homepage LCP preload, hero `fetchPriority="high"`, deferred petals/thumbs.
- Cart drawer and shop-bot JS load on demand.
- Public catalog/marketing middleware skips Supabase `getUser`. Auth refresh remains on `/admin`, `/api`, `/auth`, `/*/account`, `/*/checkout`.
- Shop cards use a lean select, city-filtered stock, SQL `take`/`skip` of 24 when filters allow.
- Catalog page/count, PDP, related products, categories, attributes, and promotions use `unstable_cache` (usually 60 s) with tag invalidation `{ expire: 0 }`.
- Homepage uses cached `listShopCatalogPage`, not the full catalog include.
- Catalog product links set `prefetch={false}` because PDPs are force-dynamic.
- Fonts limited to used weights. GTM script fetch is deferred until idle/load.
- Order admin indexes, orders list `take: 80`, florist dashboard bounds, React `cache` on staff session.
- City/category seed moved off the per-request hot path after first process success.
- Sitemap `revalidate = 3600`. A later sitemap probe returned `x-nextjs-cache: HIT`.

Image optimizer, public-page auth skip, and lean shop queries are working. Remaining cost is elsewhere.

## 3. Measured public baseline

Warm medians below are from the sequential matrix unless noted. Full samples are in `PERFORMANCE_BASELINE.json`.

### 3.1 TTFB and HTML size

| Route | Cold TTFB | Warm TTFB median | HTML identity bytes | Notes |
| --- | ---: | ---: | ---: | --- |
| `/robots.txt` | 0.83 s | 0.81 s | 995 | Floor |
| `/vi` | 1.51 s | 1.48 s | 314,997 | gzip transfer ~49–51 KB |
| `/en` | 1.52 s | 1.41 s | 307,309 | |
| `/ru` | 2.71 s | 1.43 s | 336,050 | Cold outlier |
| `/ko` | 1.48 s | 1.39 s | 312,810 | |
| `/zh` | 2.09 s | 1.48 s | 304,579 | |
| `/vi/shop` | 1.48 s | 1.48 s | 419,136 | 578 products, 24 cards |
| `/vi/shop?q=hong` | 1.48 s | 1.53 s | 425,971 | Memory search path in code |
| `/vi/shop?sort=price-asc` | 2.19 s | 1.48 s | 425,270 | Cold miss visible |
| `/vi/shop?min=500000&max=800000` | 2.26 s | 1.53 s | 424,017 | Cold miss visible |
| `/vi/shop/bouquet-img-0018` | 1.77 s | 1.48 s | 151,226 | |
| `/vi/classic` | 3.29 s | see isolated | 178,212 | Isolated warm TTFB 3.23–3.82 s |
| `/vi/contact` | 1.08 s | 1.14 s | 120,299 | |
| `/en/terms` | 1.02 s | 1.05 s | 101,931 | |
| `/vi/delivery` | 1.48 s | 1.52 s | 110,459 | |
| `/vi/checkout` | 4.22 s | 1.49 s | 93,719 | Isolated warm ~1.44 s |
| `/vi/account` | 1.32 s | 1.31 s | 142,155 | Auth refresh path |
| `/admin/login` | 1.08 s | 1.01 s | 18,989 | |
| `/api/shop/count?city=danang` | 0.87 s | 0.83 s | 13 | Near floor |
| `/api/payments/methods?city=danang` | 3.01 s | 2.91 s | 1,326 | Isolated warm 2.92–3.00 s |
| `/sitemap.xml` | 2.74 s | 1.10 s | 2,962,700 | Uncompressed download ~3 s total |
| `/feeds/google-merchant.xml` | 3.06 s | 2.95 s | 1,347,032 | 578 products, 1,230 items |

All locale HTML responses sent `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`.

Five-locale warm TTFB is similar. RU/ZH HTML is larger, not slower once warm. Locale cost is payload and serialization, not a separate slow path.

### 3.2 Lab Core Web Vitals

Lighthouse 12.8.2, simulated throttling, Chrome headless.

| Page | Form | Score | FCP | LCP | TBT | CLS | TTFB (LH) | INP |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `/vi` | mobile | 0.79 | 2.5 s | 3.7 s | 130 ms | 0 | 1,040 ms | INACCESSIBLE |
| `/vi` | desktop | 0.87 | 1.1 s | 1.5 s | 0 ms | 0.004 | 990 ms | INACCESSIBLE |
| `/vi/shop` | mobile | 0.73 | 2.5 s | 3.7 s | 110 ms | **0.166** | 1,350 ms | INACCESSIBLE |
| `/vi/shop/bouquet-img-0018` | mobile | 0.66 | 2.3 s | **8.3 s** | 140 ms | 0 | 950 ms | INACCESSIBLE |
| `/vi/checkout` | mobile | — | — | — | — | — | — | Lab run redirected to `/vi/shop` because the cart was empty. Checkout CWV not measured. |

Homepage mobile LCP element: hero bouquet image. Phases: TTFB 1,575 ms (43%), load delay 289 ms, load time 1,467 ms, render delay 359 ms.

Shop mobile LCP: first catalog card. CLS 0.166 came from one shift of the catalog intro/filter block (`Hoa cho mọi khoảnh khắc…`).

PDP mobile LCP: gallery hero. Phases: TTFB 1,479 ms, load delay 2,792 ms, load time 3,963 ms. The LCP AVIF itself was about 30 KB. Bootup time 5.5 s, mostly attributed to uncompressed chunk `3794-8ccaf3ad8a419c8d.js`.

TBT is the lab stand-in for interaction cost. Field INP and CrUX were not available: PageSpeed Insights API returned HTTP 429.

### 3.3 Payload and compression

**MEASURED:** HTML is gzipped. `/vi` identity body ~315 KB, gzip transfer ~49 KB.

**MEASURED:** these responses had **no** `Content-Encoding` even with `Accept-Encoding: gzip, deflate, br`:

| Asset | Raw bytes | Local gzip-6 estimate | Saving |
| --- | ---: | ---: | ---: |
| `/_next/static/chunks/3794-8ccaf3ad8a419c8d.js` | 241,745 | 67,178 | 72% |
| `/_next/static/chunks/4bd1b696-e199e788e58acf79.js` | 203,722 | 64,116 | 69% |
| polyfills chunk | 112,594 | 39,473 | 65% |
| main CSS `fee73e9e0fdd3a61.css` | 102,122 | 16,827 | 84% |
| `/sitemap.xml` | 2,962,700 | 116,879 | 96% |
| `/feeds/google-merchant.xml` | 1,347,032 | 46,326 | 97% |

Homepage mobile Lighthouse transferred **735 KB of script**, **115 KB of CSS**, total **1,376 KiB**. Compression audit estimated **452 KiB** wasted. Shop HTML referenced uncompressed JS totaling 562 KB and CSS 109 KB before hydration finished loading the rest.

`scripts/fix-nginx-static.sh` serves `/_next/static/` from disk with long cache and **does not enable gzip**. Live static responses have `Content-Length`, `Cache-Control: public, immutable`, and no `Content-Encoding`. That matches nginx `alias` delivery.

### 3.4 RSC payloads

RSC requests 307 to `?_rsc`, then return `text/x-component`.

| Route | Decoded RSC bytes | Gzip wire bytes | TTFB |
| --- | ---: | ---: | ---: |
| `/vi` | 153,524 | 51,289 | ~1.39 s |
| `/vi/shop` | 172,816 | 54,312 | ~1.30 s |
| PDP | 88,192 | 30,636 | ~1.28–1.40 s |
| `/vi/checkout` | 68,019 | 22,877 | ~1.31–1.44 s |

Shop RSC decoded size (173 KB) is less than shop HTML (419 KB) and still large for a client navigation.

### 3.5 Cache hit and miss

- Storefront HTML is never shared-cached. Every document is a live render.
- Catalog **data** cache is not visible in HTTP headers. Price-sort and price-filter cold TTFB (2.19 s and 2.26 s) vs warm ~1.48 s is consistent with a 60 s data-cache miss, then a hit. Warm HTML TTFB stays ~1.5 s, so data cache does not remove document render cost.
- `/api/shop/count` warm TTFB ~0.83 s, near the robots floor. Search count cold 1.78 s, then warm ~0.84 s, with one 3.3 s spike.
- Sitemap later showed `x-nextjs-cache: HIT`.
- Merchant feed advertises `s-maxage=900`, but warm TTFB stayed ~2.9 s and the body stayed 1.35 MB. **INFERENCE:** the response is regenerated or not stored in a shared cache in front of Node.

### 3.6 API times

| API | Warm TTFB | Body |
| --- | ---: | --- |
| `/api/shop/count?city=danang` | ~0.83 s | 13 bytes |
| `/api/shop/count` with `q=hong` | ~0.84 s after warm | 13 bytes |
| `/api/payments/methods?city=danang` | **~2.91 s** | 1,326 bytes |
| `/api/deploy` | ~1.48 s on first probe | 4,219 bytes |
| `/api/cron/notifications` without secret | 0.81 s | 503, 42 bytes |

`/api/*` still runs Supabase `getUser` in middleware. Count being near the floor while payment methods stay near 3 s means the extra ~2 s is not explained by middleware alone. **CODE:** `ensurePaymentMethodSettings` runs 9 sequential upserts on every methods GET.

Checkout HTML itself was ~1.44–1.49 s warm. The slow checkout dependency is the client methods fetch after paint.

## 4. Architecture findings

### 4.1 Rendering

**CODE:** `src/app/layout.tsx` `resolveHtmlLang()` calls `headers()`, so the root layout is request-dynamic.  
**CODE:** `getActiveCity()` reads `headers()` and `cookies()`. Locale layout and storefront pages call it.  
**CODE:** catalog, home, and PDP also call `readVisitorKey()` (`cookies()`).  
**CODE:** most public pages also `export const dynamic = "force-dynamic"`.  
**MEASURED:** every storefront HTML response is `private, no-store`.

Result: Full Route Cache / ISR cannot store public HTML. Data cache still helps TTFB, which is why shop warm TTFB is ~1.5 s rather than the 2.2 s cold filter miss. Document render, dictionary Flight payload, and uncached queries remain on every request.

### 4.2 Catalog, search, filters

Live shop count text: **578 sản phẩm**. Page size 24.

**CODE:** `needsMemoryPagination()` loads every matching published row when `q`, tag styles, city price sort, or deferred price filters apply.  
**CODE:** `deferPriceFilter()` is true whenever `cityId` is set. Shop always sets `cityId`. Price min/max and `sort=price-asc|desc` therefore skip SQL pagination.  
**CODE:** city price overrides are already gone (`resolveCityPrice` returns the network price). The memory path remains from the old city-price design.  
**CODE:** memory search selects only `blurbEn`/`blurbVi`, while `applyPostFilters` searches all five blurbs.  
**CODE:** `listProductTypesWithStock()` is an uncached `groupBy` on every shop request.  
**CODE:** `withActivePromotions()` runs after the catalog `Promise.all` and re-queries `city.findUnique` even though the page already has `activeCity.id`.

`/vi/classic` still calls uncached `listPublishedProducts()` with full `productInclude`, then keeps 8 cards. Isolated TTFB 3.2–3.8 s is the measured consequence at 578 products.

Sitemap also calls `listPublishedProducts()`. Warm sitemap TTFB was ~1.1 s because of cache HIT; the 3 MB uncompressed body is the remaining transfer cost.

Shop-bot recommendation loads the full published catalog, but only when the bot action runs.

### 4.3 Checkout and payment integrity

**CODE:** `repriceCheckoutItems()` queries one product or addon per cart line. Prices stay server-authoritative. Historical order snapshots are not part of this read path.  
**CODE:** `getDeliveryConfig()` upserts `DeliverySettings` on every read, including checkout GET.  
**CODE:** payment methods GET upserts 9 rows sequentially. Several of those upserts always `update` flags.  
**CODE:** checkout page calls `getCurrentCustomer()`, which calls Supabase `auth.getUser()`. Middleware also refreshes the session on checkout.

No live order was submitted. Checkout POST timing and query count are **INACCESSIBLE**. The GET methods API timing is **MEASURED**.

ONE BRAND — ONE PRICE is already the runtime rule. Phase 2 must keep server reprice and must not reintroduce city prices.

### 4.4 Locales

Dictionary source sizes: VI 47.6 KB, EN 42.6 KB, RU 63.3 KB, KO 46.3 KB, ZH 40.6 KB.  
Admin dictionaries: 76–117 KB source.

**CODE:** server imports all five storefront dictionaries. The client receives the active locale object, passed into several client islands (`SiteHeader`, `LocationBanner`, `CartDrawerRoot`, `ShopBotRoot`, filters, checkout, PDP purchase).  
**MEASURED:** home HTML 305–336 KB identity across locales; shop HTML 411–443 KB. RU shop is the largest HTML sample.

Five locales and hreflang/SEO routes were preserved in this audit. No locale was dropped.

### 4.5 Images and resource loading

Storefront product images go through `/_next/image` and returned AVIF. Homepage mobile images totaled ~309 KB. That part of the earlier image work is holding.

Remaining image issues:

- Admin product list, product form, journal cover, and some order thumbs set `unoptimized`. Authenticated byte cost was not measured.
- PDP gallery is a client component with `priority` on the active image, but Lighthouse still recorded 2.8 s LCP load delay. **INFERENCE:** uncompressed JS/CSS delays image discovery on Slow 4G simulation.
- TripAdvisor badge loads a third-party font (~27 KB) and widget assets on the homepage.
- `public/` in the repo is 84 MB. Workshop PDFs are the largest files. That is deploy/disk weight, not first-view storefront LCP.

### 4.6 Middleware and auth

Public HTML skips Supabase. `/api/shop/count` still pays middleware `getUser` because every `/api` path refreshes session. Count warm time near the floor suggests that cost is currently modest from this vantage, or the Supabase call is failing open quickly. Exact Supabase RTT is **INACCESSIBLE**.

Staff auth is a separate HMAC cookie. `getStaffSession` is request-memoized. This audit did not log in and did not weaken auth.

### 4.7 Admin

Unauthenticated `/admin` and `/admin/products` returned 307 to `/admin/login` in 1.02 s and 1.53 s. Authenticated dashboard, products, orders, customers, reports, promotions, and client navigation time are **INACCESSIBLE**.

**CODE** remaining admin costs, not live-timed:

- `AdminShell` / `AdminNav` are mounted by each page, not `admin/layout.tsx`. Client nav remounts on navigation. Nav `Link`s use default prefetch. Admin layout is `force-dynamic`.
- Owner/manager dashboard `loadDashboardStats` loads up to 5,000 orders and aggregates in JS.
- Reports load up to 2,000 full order rows and summarize in JS.
- `listAdminProducts` loads the whole catalog; the page filters in memory; thumbs are `unoptimized`.
- Inquiries list is unbounded.
- Promotions admin loads every promotion with nested products and renders an edit form per row.
- Customers list is capped at 50, with a sequential staff-email query before the list.
- Orders board already batches list + 7 counts + alerts. That is many concurrent queries. Production `connection_limit` was not visible.
- TipTap is limited to journal new/edit. It is not on the dashboard.

Florist dashboard remains bounded (`take: 24` / `80`) and city-scoped. Role isolation was not re-tested here.

### 4.8 Database, indexes, pooling

Production Postgres was not queried. Schema facts:

- `Order` has indexes on `createdAt`, `status`, `(paymentStatus, acknowledgedAt)`, `zone`, `customerId`, `(source, createdAt)`, `(branchId, deliveryDate)`, `productionDate`, `(branchId, productionDate)`.
- There is no standalone `deliveryDate` index. Calendar and alert queries filter `deliveryDate` without always constraining `branchId`.
- `Product` has `[productType, published]` but no `[published, sortOrder]` or price index.
- `ProductCityAvailability` has unique `(productId, cityId)` only. Blocked-city lookup filters `cityId + available=false`.
- `Customer` and `Inquiry` have no secondary list indexes.

Pooling docs disagree:

- `docs/supabase-migration.md` example: `connection_limit=1`
- `.env.example`: `connection_limit=5`
- `scripts/deploy-production.sh`: rewrite `1|5` to `10` and `pool_timeout=20`

Live `.env` was not read. Query counts per request and `EXPLAIN` plans are **INACCESSIBLE**. Code-estimated shop query shape is in the bottlenecks file and is not a measured count.

This VM `DATABASE_URL` is local `sisters_indexnow_test`, not production. It was not used as production evidence.

### 4.9 VPS, Node, nginx, background jobs

**INACCESSIBLE:** CPU, RAM, disk, Node version, process list, nginx full config.

**MEASURED / public health:**

- nginx/1.18.0 (Ubuntu), Next.js.
- Deploy health: `staticDirExists: true`, lock age 1 minute during sampling, log tail showed cron `deploy noop` and SHA `8a662e6`.
- No rebuild was in progress during the measurement window. Deploy-related CPU contention was not observed in this sample.
- Cron is documented every 3 minutes. A noop fetch still touches the lock file.

**CODE:** production build uses `cpus: 1`, webpack, and `--max-old-space-size=1536`. Build runs on the same VPS that serves traffic. A real rebuild can contend with request CPU; that was not happening during this audit.

### 4.10 Five-locale and SEO

Locale prefixes, sitemap, robots, and merchant feeds still respond. Merchant feed is VI/EN only by design of that route. Sitemap includes product URLs and is cached. SEO was not changed.

## 5. Required measurements: collected vs not

| Requested metric | Status |
| --- | --- |
| Cold and warm response times | MEASURED for public routes and unauthenticated admin login |
| TTFB | MEASURED |
| LCP, CLS, TBT | MEASURED in Lighthouse lab for home, shop, PDP |
| INP | INACCESSIBLE |
| Database query count per request | INACCESSIBLE (no production Prisma logs) |
| Database execution time | INACCESSIBLE |
| Network latency | MEASURED only as this VM’s TLS/TTFB floor |
| HTML, RSC, JS payload sizes | MEASURED |
| Admin client-side navigation time | INACCESSIBLE |
| Cache hit and miss | MEASURED for HTML headers, sitemap HIT, and cold vs warm filter TTFB. Data-cache counters themselves are not exposed |
| API response times | MEASURED for public APIs listed above |
| Server CPU and memory | INACCESSIBLE |
| Authenticated admin pages | INACCESSIBLE |

## 6. What this audit did not do

- No code, nginx, or database change.
- No login, no order submit, no vote, no cache bump.
- No Redis, CDN, or framework proposal without evidence. The compression gap is an nginx/static-serving fix, not a new cache tier.
- No production `EXPLAIN`. Index work stays behind a later approved read of production plans.

## 7. Stop point

Phase 2.0 stops here for founder approval. Implementation order is in `PERFORMANCE_PHASE2_ROADMAP.md`. No Phase 2.1 work starts until that approval.
