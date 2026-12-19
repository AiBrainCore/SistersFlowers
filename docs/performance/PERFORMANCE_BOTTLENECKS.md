# Sisters Flowers — Performance Phase 2 bottlenecks

Audited SHA `8a662e6`. Evidence labels match `PERFORMANCE_PHASE2_AUDIT.md`.  
Each finding lists severity, route, source, evidence, cause, solution, expected gain, risk, and regression checks.

Severity: **P0** user-facing and measured; **P1** measured or high-confidence hot path; **P2** code-backed, impact not live-timed; **P3** hygiene or needs production EXPLAIN first.

---

## B1 — Static JS/CSS and XML feeds are served uncompressed

- **Severity / priority:** P0
- **Affected routes:** every storefront and admin page that loads `/_next/static/*`; `/sitemap.xml`; `/feeds/google-merchant.xml`; likely other non-HTML text responses
- **Source:** live nginx responses; `scripts/fix-nginx-static.sh` (`location /_next/static/` sets cache headers only)
- **Measured evidence:**
  - JS `3794-…js`: 241,745 bytes, no `Content-Encoding` with `Accept-Encoding: gzip` or `br`
  - JS `4bd1…js`: 203,722 bytes, uncompressed
  - Main CSS: 102,122 bytes, uncompressed
  - Sitemap: 2,962,700 bytes, uncompressed; warm download ~3.0 s
  - Merchant XML: 1,347,032 bytes, uncompressed; warm TTFB ~2.9 s, total often 4+ s
  - HTML **is** gzipped (`/vi` ~49 KB on the wire)
  - Lighthouse homepage: scripts 735 KB transfer; compression savings estimate 452 KiB
  - Local gzip-6 estimate: JS −72%/−69%, CSS −84%, sitemap −96%, merchant XML −97%
- **Root cause:** HTML compression is applied on the Next/proxy path. Hashed static files are served by nginx `alias` without gzip/brotli. XML responses also leave the origin uncompressed. Default nginx `gzip_types` is `text/html` only.
- **Proposed solution:** Enable gzip (and brotli if the module is already installed) for `text/css`, `application/javascript`, `application/xml`, `text/xml`, `application/json`, and `image/svg+xml`. Keep already-compressed fonts and images uncompressed. Do this in nginx, not with a new cache product. Confirm with `Content-Encoding: gzip` on the four assets above.
- **Expected improvement:** About 450 KB less transfer on a first mobile homepage view. Faster LCP load delay on simulated Slow 4G. Sitemap and merchant downloads drop from megabytes to ~50–120 KB.
- **Implementation risk:** Low if limited to compression directives and `nginx -t` before reload. Wrong `gzip_types` can double-compress or skip fonts. Reload is a production config change and needs founder approval.
- **Regression testing:** Homepage, shop, PDP, checkout, admin login: CSS/JS 200, gzip on, page still styled. Sitemap and merchant XML still parse. Image/AVIF and woff2 unchanged. Re-run Lighthouse compression audit.

---

## B2 — Public HTML is fully dynamic and warm TTFB stays ~1.4–1.5 s

- **Severity / priority:** P0
- **Affected routes:** `/vi`, `/en`, `/ru`, `/ko`, `/zh`, shop, PDP, legal, delivery, checkout, account
- **Source:** `src/app/layout.tsx` `resolveHtmlLang()` → `headers()`; `src/lib/locations.ts` `getActiveCity()`; `src/lib/product-votes.ts` `readVisitorKey()`; widespread `export const dynamic = "force-dynamic"`
- **Measured evidence:** every locale HTML response `Cache-Control: private, no-cache, no-store`. Warm TTFB median `/vi` 1.48 s, `/vi/shop` 1.48 s, PDP 1.48 s, checkout 1.49 s. Floor `robots.txt` ~0.81 s. Lighthouse homepage TTFB 1,040 ms; mobile LCP 3.7 s with TTFB 43% of LCP.
- **Root cause:** Request APIs in the root layout and city/vote cookies force a live render. Catalog data may be cached for 60 s, but the document cannot be reused. Legal pages still export `force-dynamic` even though they are mostly copy.
- **Proposed solution:** After approval, split cacheable shells from request-specific bits. Keep city and vote personalization, but stop forcing the entire document dynamic where a short public cache is safe. Do not cache admin, account, or checkout HTML. Do not share private customer data. Preserve five locales and SEO `lang`.
- **Expected improvement:** Warm TTFB closer to the network floor on cacheable marketing pages. Catalog pages may improve less until personalization is isolated.
- **Implementation risk:** Medium. Wrong caching can leak city, vote, or session HTML. Must keep `private, no-store` on checkout/account/admin.
- **Regression testing:** Five locales, city cookie switch, vote state, guest vs logged-in header, SEO `html lang`, hreflang, checkout pricing unchanged.

---

## B3 — Payment-method GET spends ~3 s and writes on read

- **Severity / priority:** P0
- **Affected routes:** `/api/payments/methods`, checkout client load, admin payments page
- **Source:** `src/lib/payments/catalog.ts` `ensurePaymentMethodSettings()`, `listPaymentMethodsForDisplay()`; `src/app/api/payments/methods/route.ts`; `src/app/admin/payments/page.tsx` (ensure called twice)
- **Measured evidence:** isolated GET TTFB 3.002 s, 2.918 s, 2.961 s; body 1,326 bytes. `/api/shop/count` warm TTFB ~0.83 s on the same `/api` middleware path.
- **Root cause:** Every display read runs 9 sequential `paymentMethodSetting.upsert`s. Several methods always write flags. Checkout then waits on this fetch after HTML.
- **Proposed solution:** Read settings with `findMany`. Seed or repair rows in admin/save or a one-time ensure, not on every GET. Keep the same enabled/coming-soon rules. Do not change which methods are selectable.
- **Expected improvement:** Methods API from ~2.9 s toward the ~0.8 s API floor. Checkout payment UI appears sooner. Fewer write locks on a read path.
- **Implementation risk:** Medium. A missing row must still fail closed or be created by an explicit admin/bootstrap path. Payment integrity and VietQR-only storefront rules must stay.
- **Regression testing:** Checkout methods list, admin payments toggles, stub wallets stay Soon, COD/cash/WhatsApp stay off online, order submit still server-reprices.

---

## B4 — `/vi/classic` loads the full catalog on every request

- **Severity / priority:** P1
- **Affected routes:** `/vi/classic` and other locale classic homes
- **Source:** `src/app/[locale]/classic/page.tsx` `listPublishedProducts()`; `src/lib/products.ts` `listPublishedProducts()` full `productInclude`
- **Measured evidence:** isolated TTFB 3.819 s, 3.229 s, 3.281 s. Sequential warm samples reached 7–9 s under probe load. HTML 178 KB identity.
- **Root cause:** Uncached full-catalog include for 578 published products, then `slice(0, 8)`.
- **Proposed solution:** Use the same cached lean catalog page as the current homepage, or a dedicated cached featured query. Keep classic URL and visuals.
- **Expected improvement:** Classic TTFB from ~3.3 s toward the ~1.5 s homepage band.
- **Implementation risk:** Low. Same published/city visibility rules must apply.
- **Regression testing:** Classic featured cards, city stock hiding, five locales, promotions badges.

---

## B5 — Search, price sort, and price filters load all 578 products in Node

- **Severity / priority:** P1
- **Affected routes:** `/[locale]/shop` with `q`, `sort=price-asc|price-desc`, `min`/`max`, some size bands; `/api/shop/count` for the same queries
- **Source:** `src/lib/products.ts` `needsMemoryPagination()`, `deferPriceFilter()`, `listShopCatalogPageUncached()`, `countShopCatalogUncached()`; shop always passes `cityId`
- **Measured evidence:** live catalog **578** products. Price-sort cold TTFB 2.194 s vs warm 1.48 s. Price-filter cold 2.262 s vs warm 1.53 s. Default shop warm 1.48 s. Search isolated samples were mixed with TLS spikes; one warm search TTFB was 1.50 s.
- **Root cause:** Memory pagination remains because price filters once needed city overrides. Those overrides are gone. `deferPriceFilter()` still returns true whenever `cityId` is set, so SQL price predicates and SQL sort are skipped. Search must scan in process for accent-insensitive matching.
- **Proposed solution:** After approval, push network `price` filters and price sort into SQL `where`/`orderBy`/`take`/`skip`. Keep city availability as a stock filter, not a price override. Keep accent-insensitive search; if it stays in memory, cache the filtered id list and stop selecting unused columns. Load all five blurbs only if search still uses them.
- **Expected improvement:** Filter/sort cold TTFB closer to default shop. Count API for price filters stops scanning 578 rows. Memory growth stays bounded as the catalog grows.
- **Implementation risk:** Medium. ONE BRAND — ONE PRICE must remain. Size-band OR filters need a correct SQL equivalent. Search result quality must not drop for VI/EN/RU/KO/ZH.
- **Regression testing:** Default shop, search `hong`/`hồng`, price presets, custom min/max, price sort, city switch, empty results, result counts, five locales.

---

## B6 — Merchant feed regenerates a 1.35 MB uncompressed catalog

- **Severity / priority:** P1
- **Affected routes:** `/feeds/google-merchant.xml`, `?lang=en`
- **Source:** `src/app/feeds/google-merchant.xml/route.ts` `dynamic = "force-dynamic"`, `revalidate = 0`; `src/lib/google-merchant/feed.ts` `buildGoogleMerchantFeed()`, `getGoogleMerchantSettings()` upsert-on-read
- **Measured evidence:** 578 products, 1,230 items, 1,347,032 bytes, no gzip. Warm TTFB 2.84–2.95 s on the first matrix; isolated samples 2.94 s, 2.94 s, 4.28 s. Header claims `s-maxage=900`.
- **Root cause:** Full product include on each request, settings upsert, no effective shared cache in front of Node, no compression.
- **Proposed solution:** Compress first (B1). Then cache the built feed for the advertised 900 s and invalidate on catalog/price/promo writes. Replace settings upsert-on-read with find-or-bootstrap. Do not change feed item identity or prices.
- **Expected improvement:** Repeat feed fetches near TTFB floor after cache; transfer ~46 KB if gzipped.
- **Implementation risk:** Medium. Stale price or availability in Merchant Center is a business risk. Cache TTL must stay short and invalidation must include promotions and city stock.
- **Regression testing:** Item count, VI/EN titles, prices match storefront network price, unavailable city stock omitted, issues header stays 0 on a known-good catalog.

---

## B7 — Delivery settings upsert on every checkout/delivery read

- **Severity / priority:** P1
- **Affected routes:** `/[locale]/checkout`, `/[locale]/delivery`, order submit, admin delivery
- **Source:** `src/lib/delivery-settings.ts` `getDeliveryConfig()` `prisma.deliverySettings.upsert({ update: {} })`
- **Measured evidence:** checkout HTML warm TTFB ~1.44–1.49 s (not a 3 s outlier after warm-up). Write cost is **CODE**; production write latency was not isolated.
- **Root cause:** Read path ensures the row exists by upserting every time.
- **Proposed solution:** `findUnique` and fall back to `CITY_DEFAULTS` if missing. Create rows in admin save or a one-time bootstrap.
- **Expected improvement:** Removes a write from every checkout and delivery GET. Helps pooler write load. HTML TTFB gain may be small compared with B2/B3.
- **Implementation risk:** Low if defaults stay identical to current `CITY_DEFAULTS`.
- **Regression testing:** Da Nang and Da Lat fees, checkout quote, admin delivery edit, order submit fee snapshot.

---

## B8 — Checkout reprice is one query per cart line

- **Severity / priority:** P1
- **Affected routes:** order submit server action
- **Source:** `src/lib/payments/pricing.ts` `repriceCheckoutItems()` loop with `product.findFirst` / `addon.findFirst`
- **Measured evidence:** **INACCESSIBLE.** No order was submitted. Finding is **CODE**.
- **Root cause:** Sequential per-line lookups. City and promotions are already loaded once.
- **Proposed solution:** Load all requested product slugs and addon slugs in two `findMany` calls, then reprice in memory. Keep server-authoritative prices, size checks, and snapshot fields. Do not trust client amounts.
- **Expected improvement:** Submit latency scales with 2 queries instead of N. Matters for multi-item carts.
- **Implementation risk:** Medium. Must preserve unavailable-item errors, size rejection, and historical order line snapshots.
- **Regression testing:** Existing pricing acceptance tests, multi-item cart, addon lines, promo percent, unpublished slug rejected, city stock block.

---

## B9 — PDP mobile LCP is 8.3 s in lab

- **Severity / priority:** P1
- **Affected routes:** `/[locale]/shop/[slug]`
- **Source:** `src/components/product-gallery.tsx` client gallery; PDP `force-dynamic`; uncompressed shared JS/CSS (B1)
- **Measured evidence:** Lighthouse mobile PDP score 0.66, LCP 8.3 s, TBT 140 ms, CLS 0, HTML TTFB 950 ms. LCP phases: load delay 2,792 ms, load time 3,963 ms. LCP image ~30 KB AVIF. Bootup 5.5 s, mostly chunk `3794`.
- **Root cause:** Gallery image is discovered late under simulated Slow 4G while 700 KB+ of uncompressed script/CSS download. Document TTFB is not the main LCP slice.
- **Proposed solution:** Do B1 first, then remeasure. If LCP is still slow, add a PDP hero preload matching the gallery `sizes`/`quality`, and keep the gallery client boundary as small as possible.
- **Expected improvement:** After compression, LCP load delay/time should fall. Exact post-gzip LCP is unknown until remeasured.
- **Implementation risk:** Low for compression. Preload must not fetch the wrong gallery image.
- **Regression testing:** PDP mobile/desktop, gallery swipe, related products, five locales, Lighthouse LCP element still the product photo.

---

## B10 — Shop mobile CLS is 0.166

- **Severity / priority:** P1
- **Affected routes:** `/[locale]/shop`
- **Source:** shop page layout; Lighthouse culprit `div.relative.mx-auto.max-w-6xl` catalog intro/filter region
- **Measured evidence:** CLS 0.166, one shift, score contribution 0.166. Homepage CLS 0. PDP CLS 0.
- **Root cause:** Catalog header/filter block changes height after first paint. Exact widget (filters, city bar, fonts) was not isolated beyond the Lighthouse node.
- **Proposed solution:** Reserve stable min-height for the intro/filter stack, avoid late-inserted banners above the grid, keep image aspect ratios already used on cards.
- **Expected improvement:** CLS from 0.166 to ≤0.1.
- **Implementation risk:** Low. Visual identity and mobile 2-column grid must stay.
- **Regression testing:** 320–430 px and desktop, filter sheet open/close, city bar, five locales with longer Vietnamese strings.

---

## B11 — Full active-locale dictionary is serialized into client islands

- **Severity / priority:** P2
- **Affected routes:** all storefront pages
- **Source:** `src/app/[locale]/layout.tsx` passes `dictionary` into `SiteHeader`, `LocationBanner`, `CartDrawerRoot`, `ShopBotRoot`; pages pass the same object into filters, checkout, PDP
- **Measured evidence:** dictionary source 41–63 KB per locale. Decoded RSC: home 154 KB, shop 173 KB, PDP 88 KB, checkout 68 KB. HTML identity home ~315 KB, shop ~419 KB.
- **Root cause:** Client components receive the whole `Dictionary`, not the keys they use. RSC may share references, but the Flight payload is still large.
- **Proposed solution:** Pass per-island slices. Keep five locale files. Do not drop strings.
- **Expected improvement:** Smaller HTML/RSC, less parse time. Warm TTFB gain uncertain until measured.
- **Implementation risk:** Medium. Missing a key breaks UI in one locale.
- **Regression testing:** Header, cart, bot, filters, checkout, PDP in all five locales.

---

## B12 — Shop request still does uncached work after the 60 s catalog cache

- **Severity / priority:** P2
- **Affected routes:** `/[locale]/shop`, homepage
- **Source:** `listProductTypesWithStock()` uncached `groupBy`; `withActivePromotions()` after catalog; `resolveCityId()` extra `city.findUnique`; vote query `getVisitorVotesMap()`
- **Measured evidence:** warm shop TTFB stays ~1.48 s even when filter cold-miss penalty disappears. Query count **INACCESSIBLE**.
- **Root cause:** HTML is dynamic, and not every shop query is cached. Promotions are applied sequentially after the catalog batch.
- **Proposed solution:** Cache product-type chips with the catalog tag. Pass `activeCity.id` into promotion attach. Run promotions in the same `Promise.all` where inputs allow. Keep vote personalization uncached or request-scoped.
- **Expected improvement:** Tens to a few hundreds of ms, not a full second, unless combined with B2.
- **Implementation risk:** Low if cache tags include catalog and promotions bumps.
- **Regression testing:** Type chips hide empty types, sale badges, city switch, admin product save invalidation.

---

## B13 — Product votes expire the entire shop catalog cache

- **Severity / priority:** P2
- **Affected routes:** shop, homepage, PDP after a like/rating
- **Source:** `src/app/api/products/vote/route.ts` `revalidateTag(SHOP_CATALOG_TAG, { expire: 0 })`
- **Measured evidence:** **CODE** plus comment that path invalidation was already narrowed. Vote POST was not executed in this audit.
- **Root cause:** Like counts live on catalog cards, so a vote drops every catalog cache key.
- **Proposed solution:** Keep card counts eventually consistent for ≤60 s, or invalidate only `product:${slug}` and accept brief stale counts on the grid. Do not restore full-path revalidation.
- **Expected improvement:** Shop stays warm during browsing sessions with votes.
- **Implementation risk:** Low. Counts may lag up to the cache TTL.
- **Regression testing:** Vote on PDP updates that product; shop remains available; no stale price.

---

## B14 — Addon cache tag is never bumped

- **Severity / priority:** P2
- **Affected routes:** PDP extras; admin addons
- **Source:** `src/lib/addons.ts` `listActiveAddons()` tags `["addons"]`; no `revalidateTag("addons")` in the repo
- **Measured evidence:** **CODE**. Stale window up to 300 s.
- **Root cause:** Admin addon writes do not expire the storefront tag.
- **Proposed solution:** Call `revalidateTag("addons", { expire: 0 })` from addon mutations.
- **Expected improvement:** Correctness. Small performance effect.
- **Implementation risk:** Low.
- **Regression testing:** Admin addon price/active change appears on PDP within one request after save.

---

## B15 — Admin navigation remounts and prefetches force-dynamic pages

- **Severity / priority:** P2
- **Affected routes:** all authenticated `/admin/*`
- **Source:** `src/app/admin/layout.tsx` thin layout; `src/app/admin/_shell.tsx` mounts `AdminNav`; `src/components/admin/admin-nav.tsx` default `Link` prefetch
- **Measured evidence:** Authenticated nav time **INACCESSIBLE**. Unauthenticated `/admin` 307 in 1.02 s.
- **Root cause:** Nav lives on each page, so client state remounts. Default prefetch can wake many force-dynamic admin RSC renders.
- **Proposed solution:** Move `AdminShell` into the admin layout after auth. Set `prefetch={false}` on dense admin nav, matching order-detail links. Keep role and city checks on the server.
- **Expected improvement:** Faster admin section switches. Less background DB load. Unmeasured until a staff session is available.
- **Implementation risk:** Medium. Layout auth must not weaken `requireStaff` or city scope.
- **Regression testing:** Florist/manager/owner nav, denied sections, mobile drawer, logout, five admin locales.

---

## B16 — Dashboard and reports aggregate thousands of orders in Node

- **Severity / priority:** P2
- **Affected routes:** `/admin`, `/admin/reports`, payments CSV
- **Source:** `src/lib/admin-dashboard-stats.ts` `findMany` `take: 5000`; `src/lib/payments/reporting.ts` `take: 2000` with full `include`
- **Measured evidence:** **INACCESSIBLE** without staff login. Code loads rows then sums in JS. If more than 5,000 orders match, KPIs silently use the first 5,000 by `createdAt asc`.
- **Root cause:** Range stats are computed in process instead of SQL `aggregate`/`groupBy`.
- **Proposed solution:** SQL sums and counts for revenue, payments, city mix, and chart buckets. Keep florist dashboard free of financial KPIs. Keep city scope in the SQL `where`.
- **Expected improvement:** Lower admin TTFB and memory on year/custom ranges. Correct totals past 5,000 orders.
- **Implementation risk:** Medium. Finance numbers must match current definitions, including cancelled exclusion and payment sums.
- **Regression testing:** Day/week/month/year/custom, city filters, manager vs owner, florist still sees no finance, CSV totals.

---

## B17 — Admin catalog and inquiry lists are unbounded

- **Severity / priority:** P2
- **Affected routes:** `/admin/products`, `/admin/inquiries`, `/admin/promotions`, `/admin/vouchers`
- **Source:** `listAdminProducts()` no `take`; inquiries `findMany` no `take`; `listAllPromotionsAdmin()` nested products; product thumbs `unoptimized`
- **Measured evidence:** Live storefront catalog 578 products. Admin HTML/bytes **INACCESSIBLE**.
- **Root cause:** Lists fetch all rows and filter in memory. Product images skip the optimizer.
- **Proposed solution:** SQL filter + pagination. Optimized 72–200 px thumbs. Keep search across EN/VI at minimum; add RU/KO/ZH if those names are shown.
- **Expected improvement:** Admin products page stays usable as the catalog grows. Less image bandwidth for staff.
- **Implementation risk:** Low to medium. Staff must still find hidden products.
- **Regression testing:** Product search, publish filters, city stock display, inquiry city scope, promotion edit.

---

## B18 — `Order.deliveryDate` filters are not covered by a dedicated index

- **Severity / priority:** P3 until EXPLAIN
- **Affected routes:** `/admin/orders` calendar, production alerts, florist work plan
- **Source:** `prisma/schema.prisma` `Order` indexes; `src/lib/order-production-plan.ts` `ordersCalendarDayWhere()`; `src/lib/order-production-alerts.ts`
- **Measured evidence:** **INACCESSIBLE.** No production `EXPLAIN`. Existing composite is `(branchId, deliveryDate)`.
- **Root cause:** Delivery-day queries often filter `deliveryDate` without `branchId`. City scope uses branch/city joins or `zone`.
- **Proposed solution:** Only after approved production `EXPLAIN`: add `@@index([deliveryDate])` or `(deliveryDate, status)` if the plan shows a sequential scan. This is a migration and is out of Phase 2.0.
- **Expected improvement:** Unknown until plans and order counts are measured. Do not add the index on speculation alone if the table is still small.
- **Implementation risk:** Migration risk. Requires founder approval. No Redis or infra change.
- **Regression testing:** Orders day calendar, florist board, alerts, city-scoped staff.

---

## B19 — Sitemap generation still uses the full product include

- **Severity / priority:** P3
- **Affected routes:** `/sitemap.xml`
- **Source:** `src/app/sitemap.ts` `listPublishedProducts()`; `revalidate = 3600`
- **Measured evidence:** later probe `x-nextjs-cache: HIT`, warm TTFB ~1.03–1.13 s, body 2.96 MB uncompressed, download ~3 s.
- **Root cause:** Cache hides generation cost on HIT. Miss still loads the full catalog include. Transfer cost is B1.
- **Proposed solution:** Compress (B1). On miss, select slug/updatedAt/images only.
- **Expected improvement:** Smaller miss cost; much smaller download after gzip.
- **Implementation risk:** Low. Sitemap must keep five locale URLs and images Google already expects.
- **Regression testing:** URL count, locale alternates, product image entries, cache revalidate after catalog change.

---

## B20 — Connection-limit documentation disagrees; live pool size unknown

- **Severity / priority:** P3
- **Affected routes:** all DB-backed routes, especially admin `Promise.all` boards
- **Source:** `src/lib/db.ts`; `.env.example`; `docs/supabase-migration.md`; `scripts/deploy-production.sh`
- **Measured evidence:** Live `connection_limit` **INACCESSIBLE**.
- **Root cause:** Historical Hostinger/pooler limits left three documented values: 1, 5, and deploy-time 10.
- **Proposed solution:** After approval, read production pool flags without printing secrets. Align docs. Change the limit only if traces show P2024 or queueing.
- **Expected improvement:** Unknown until the live value is known.
- **Implementation risk:** Raising the pool too far can exhaust Supabase pooler slots. No new database infrastructure.
- **Regression testing:** Shop, sitemap, admin orders board, deploy build.

---

## Not bottlenecks, or already handled

- Public-page Supabase skip: already done. Checkout/account/admin/api still refresh session, which is required.
- Storefront image optimizer: measured AVIF thumbs; do not revert to original files.
- Homepage catalog: already uses cached lean page, not `listPublishedProducts`.
- Redis / extra cache servers: not justified. The measured gaps are compression, dynamic HTML, write-on-read, and full-catalog scans.
- Framework replacement: not justified.

## Measurement gaps that block admin ranking

Authenticated admin TTFB, navigation time, query counts, `EXPLAIN`, VPS CPU/RAM, and field INP were not collected. Admin items B15–B18 stay code-ranked until a founder-approved read-only staff session or production plan dump is available. No customer rows should be copied into the audit artifacts.
