# Homepage V2 — Phase 2 diagnostics (read-only production evidence)

This branch does **not** deploy, change marketing tags, alter the catalog, or
modify production data. The only application change is the stable homepage H1.

## What actually makes mobile LCP late

Thirty production Lighthouse 12.8.2/Chrome 157 runs were collected: three
mobile (390 × 844) and three desktop (1440 × 1000) for each of vi/en/ru/ko/zh,
with Lighthouse simulated throttling and analytics collection blocked.
Metrics below are independent medians. The phase breakdown is from the
**observed trace**; it must not be added to the simulated Lighthouse LCP.

| Locale | Simulated LCP | Observed LCP | Observed TTFB | Image discovery delay | Image load | Render delay |
|---|---:|---:|---:|---:|---:|---:|
| vi | 7.61 s | 5.42 s | 3.31 s | 0.02 s | 1.03 s | 0.05 s |
| en | 7.20 s | 4.74 s | 3.67 s | 0.05 s | 0.98 s | 0.05 s |
| ru | 7.97 s | 6.58 s | 5.27 s | 0.03 s | 1.05 s | 0.04 s |
| ko | 7.92 s | 4.42 s | 3.35 s | 0.02 s | 1.03 s | 0.06 s |
| zh | 7.75 s | 5.54 s | 4.44 s | 0.03 s | 1.01 s | 0.06 s |

The LCP element was the same **first Hero bouquet image** in all 15 mobile
runs. Next's image URL used width 750 and quality 50; the actual response was
AVIF, approximately 19 KB transferred. Desktop chose width 640, approximately
15 KB. The first picture is eager/high-priority, with mutually exclusive
mobile/desktop media preloads. Browser probes observed one actual image
request and only the first of eight slides loading initially. These findings
do not support arbitrarily reducing image quality or adding another preload.

The largest observed cost is variable document TTFB across **all** locales,
followed by approximately one second for the image request. Discovery and
render delays are small; mobile CLS was zero in all 15 runs. Mobile transferred
approximately 672–674 KiB of scripts and 185–254 KiB of fonts. GTM and other
third-party scripts contribute to main-thread work (TBT medians 184–250 ms),
but current evidence does not establish them as the main LCP delay. No
hydration mismatch was observed in the earlier five-locale browser check;
the English page logged a third-party ratings widget error. Do not remove
GTM, GA4, Google Ads, Ivory, checkout, or merchant widgets on these facts.

**Measurement caveats:** the founder's earlier mobile 95/desktop 100/LCP
1.8 s/CLS 0 measurements lack a comparable URL/device/network/version record.
A controlled *local* before/after V2 test was 82 → 81 mobile and 99 → 99
desktop; this is not a production A/B. Unkeyed PSI returned 429 and the
CrUX API returned 403, so real-user INP and field LCP are unverified. Desktop
simulated LCP can even appear earlier than observed TTFB: these are different
models, not a physical response sequence. Some runs have inconsistent
simulated breakdown phases, so only observed phases inform the diagnosis.

## Corrective plan and acceptance

1. **Confirmed defect, fixed in this PR:** the original H1 was inside the
   first `inert` slide and disappeared from the accessible tree on manual
   or automatic rotation. Keep the same localized H1 visibly outside the
   slide rail, turn slide titles into presentational paragraphs, and test
   exactly one non-inert H1 in each of the five locales. The admin preview
   retains its localized heading.
2. **Server diagnosis, not a speculative code change:** add request-scoped,
   non-secret server timing for homepage document, the two Hero Prisma reads,
   database pool wait, and image origin/cache; correlate with CDN/edge and
   repeat with the same locale, city, cache state, connection and deployment.
   The production HTTP response currently has no Server-Timing, so attributing
   multiple seconds to the new Hero DB reads is unsupported. In a separate
   seeded local fixture the two reads added roughly 0.08–0.09 ms median;
   that is not a production estimate.
3. If timing shows that dynamic document rendering dominates, profile the
   existing homepage DB queries/cache strategy while preserving city-specific
   campaigns and personalisation. If image delivery dominates independently,
   A/B test its cache and responsive candidate *without* degrading quality.
   Profile GTM/font/JS work only against the same controlled page load.
4. Repeat three Lighthouse runs per locale/device under identical conditions
   after a separately approved deployment. Confirm SSR canonical/hreflang,
   JSON-LD, both city links, one accessible H1 after manual/automatic rotation,
   checkout/analytics behaviour, and CrUX p75 if account access becomes
   available. Targets of mobile LCP ≤2.5 s and Performance ≥90 are goals,
   **not** claims delivered by the H1 fix. Browser navigation Lighthouse
   does not provide a valid real-user INP value.

## Merchant feed diagnostics: 53 entries on 49 products

These are local feed resolver warnings. The combined Vietnamese feed still
exports 578 products. They are **not** confirmed Google Merchant Center
disapprovals. These seven groups were reproduced from read-only production
catalog checks; `funeral_name_conflict` overlaps `funeral_occasion_conflict`
on exactly four products.

| Reason | Count | Affected SKU → slug |
|---|---:|---|
| `more_than_three_colors` | 26 | SF-0914 → basket-img-0914; SF-0934 → basket-img-0934-2; SF-0945 → basket-img-0945; SF-0946 → basket-img-0946; SF-0947 → basket-img-0947; SF-0955 → basket-img-0955; SF-0975-2 → basket-img-0975; SF-0997 → basket-img-0997; SF-1009 → basket-img-1009; SF-1012 → basket-img-1012; SF-1026 → basket-img-1026; SF-1056 → bouquet-img-1056; SF-1060 → basket-img-1060; SF-1061 → bouquet-img-1061; SF-1315 → bouquet-img-1315; SF-1336 → basket-img-1336; SF-3329 → bouquet-img-3329; SF-3405 → bouquet-img-3405; SF-4063 → basket-img-4063; SF-4689 → bouquet-img-4689; SF-5882 → basket-img-5882; SF-7036 → bouquet-img-7036; SF-8251 → bouquet-img-8251; SF-8420 → bouquet-img-8420; SF-8853 → bouquet-img-8853; SF-9347 → bouquet-img-9347 |
| `funeral_occasion_conflict` | 11 | SF-1774 → stand-funeral-img-1774; SF-1776 → stand-funeral-img-1776; SF-1784 → stand-funeral-img-1784; SF-1785 → stand-funeral-img-1785; SF-1786 → stand-funeral-img-1786; SF-1838 → stand-funeral-img-1838; SF-1840 → stand-funeral-img-1840; SF-1845 → stand-funeral-img-1845; SF-1846 → stand-funeral-img-1846; SF-1856 → stand-funeral-img-1856; SF-1858-2 → stand-funeral-img-1858 |
| `category_review` | 9 | SF-1780 → stand-funeral-img-1780; SF-1794 → stand-funeral-img-1794; SF-1799 → stand-funeral-img-1799; SF-1819 → stand-funeral-img-1819; SF-1823 → stand-funeral-img-1823; SF-1827 → stand-funeral-img-1827; SF-1833 → stand-funeral-img-1833; SF-1834 → stand-funeral-img-1834; SF-1865 → stand-funeral-img-1865 |
| `funeral_name_conflict` | 4 | SF-1774 → stand-funeral-img-1774; SF-1784 → stand-funeral-img-1784; SF-1785 → stand-funeral-img-1785; SF-1838 → stand-funeral-img-1838 |
| `product_type_review` | 1 | SF-1806 → stand-funeral-img-1806 |
| `missing_color` | 1 | SF-XMAS-TREE → decorated-christmas-tree |
| `missing_flowers` | 1 | SF-3937 → bouquet-img-3937 |

Review the funeral name/occasion conflicts first, then category/type review,
then flower/color facts. Confirm actual disapproval and visibility in Merchant
Center before making product-level decisions; this PR changes none of them.
