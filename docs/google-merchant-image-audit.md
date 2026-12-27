# Google Merchant Center image audit — 27 December 2026

## Conclusion

All 747 records in the supplied Merchant Center report come from the website data source `sistersflowers.vn`, which represents products Google discovered automatically. None of the reported identifiers exactly matches an identifier exported by the current controlled Merchant feeds. All current images exported by those feeds were publicly accessible and valid during this audit.

The report covers 555 unique identifiers: 262 English, 265 Russian, 218 Korean and 2 Chinese records. There are no Vietnamese records. By country: 652 Vietnam, 84 Russia, 9 Ukraine and 2 South Korea.

## Example products

All five products are published and enabled for Google Shopping. Each was imported from an original photo (`sourceKey`); its content was enriched by AI.

| Reported ID | Database ID | Original file | Controlled Merchant IDs |
| --- | --- | --- | --- |
| bouquet-img-5621 | cmwf98m55003rhp6ch36fx90q | IMG_5621.jpeg | SF-5621-sm, SF-5621-md, SF-5621-lg |
| bouquet-img-4214 | cmwf9675n002thp6cydhulsop | IMG_4214.jpeg | SF-4214-sm, SF-4214-md, SF-4214-lg |
| stand-congrats-img-9100 | cmwgf24pe001uy2pibpcb4tht | stand-congrats:IMG_9100.jpeg | SF-9100 |
| stand-funeral-img-1780 | cmwwdc38f000egradqfg3zp3s | stand-funeral:IMG_1780.jpeg | SF-1780 |
| bouquet-img-3679 | cmwf95gna002khp6c8ave8yo4 | IMG_3679.jpeg | SF-3679-sm, SF-3679-md, SF-3679-lg |

Current image URLs for these products:

| Product | Primary image | Additional JPEG | Dimensions | Result |
| --- | --- | --- | --- | --- |
| bouquet-img-5621 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-5621/main.webp | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-5621/main.jpg | 1350×1800 | Both HTTP 200 |
| bouquet-img-4214 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-4214/main.webp?v=upright1 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-4214/main.jpg?v=upright1 | 1350×1800 | Both HTTP 200 |
| stand-congrats-img-9100 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/stand-congrats/stand-congrats-img-9100/main.webp | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/stand-congrats/stand-congrats-img-9100/main.jpg | 718×1276 | Both HTTP 200 |
| stand-funeral-img-1780 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/stand-funeral/stand-funeral-img-1780/main.webp | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/stand-funeral/stand-funeral-img-1780/main.jpg | 718×1276 | Both HTTP 200 |
| bouquet-img-3679 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-3679/main.webp?v=upright1 | https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/bouquet/bouquet-img-3679/main.jpg?v=upright1 | 1350×1800 | Both HTTP 200 |

## Comparison across feeds and pages

- Production contains 578 published products, all enabled for Google Shopping.
- Each of the five online feeds (`vi`, `en`, `ru`, `ko`, `zh`) contains 1,230 items. Each local inventory feed contains 2,460 records for Da Nang and Da Lat. Local inventory feeds reference the primary product IDs and do not contain separate image URLs.
- All five XML feeds, all five TSV feeds and the legacy URL `?city=danang&lang=vi` agree on product IDs and image URLs. Every exported image matches the production database. All local inventory IDs exist in the online feeds.
- The sitemap contains 2,890 localized product pages, and every product image in it matches the database.
- The five example products were checked on their product pages in all five languages (25 pages). Their structured data uses the existing `SF-…` SKU and the same primary image as the feeds.
- All 733 distinct product pages corresponding to mapped affected records, in the languages reported by Google, were also checked. All returned HTTP 200 (one timed out and succeeded on retry), and their structured data matched the database SKU and image.
- Homepage and catalog structured data previously omitted the SKU. This allowed listing pages to describe products without the identifier used by the controlled feeds.
- 735 of the 747 reported records map to 413 current products through slugs or numeric suffixes. The remaining 12 records are ambiguous or use long identifiers that cannot be uniquely matched: 11 long numeric identifiers and the ambiguous identifier `0934`, which matches two basket products.
- The Merchant Center CSV does not include the image URL that Google stored for each failed record. Therefore the exact image URL behind every individual Google error cannot be recovered from this export.

## Image validation

| Check | Result |
| --- | ---: |
| Unique image URLs in controlled feeds | 1,156 |
| Working | 1,156 |
| Broken | 0 |
| Redirects | 0 |
| WebP / JPEG | 578 / 578 |
| Images smaller than 500×500 | 0 |

Every unique primary and additional image URL was downloaded with an anonymous HTTP GET using a Googlebot-Image user agent. All returned HTTP 200, the Content-Type matched the decoded format, and every file decoded completely. The smallest width was 592 px and the smallest height was 960 px. The largest file was 906,040 bytes; total downloaded data was approximately 226 MB.

Five additional Next.js optimized image URLs, one for each example product, also returned valid images. Total: 1,161 unique image URLs checked, all working.

## Storage, CDN and crawling

- The Supabase `catalog` bucket is public and allows JPEG, WebP and PNG. All 1,154 Supabase image references in the database exist in Storage. The remaining two images are the Christmas tree files served by `sistersflowers.vn`.
- Images are delivered through Cloudflare. Supabase images have `Cache-Control: public, max-age=31536000`. The `?v=upright1` parameter is a stable cache version, not a signed or expiring URL.
- No authentication or cookies were required. Cloudflare may set its own bot-management cookie in the response, but requests did not send cookies.
- Supabase image responses include `X-Robots-Tag: none`. This header is present on all Supabase catalog images, including images of products that Google did not report. It can affect indexing in Google Images, but the current audit does not establish it as the cause of these Merchant Center errors. The header is controlled by Supabase.
- `https://sistersflowers.vn/robots.txt` allows public pages, `/catalog/` and `/_next/image`. It blocks private areas such as `/admin` and `/api`. The Supabase project's `/robots.txt` returns 404, which does not block crawling.
- Recent Supabase Storage logs showed successful public image reads and no failed storage responses.

## Root causes

1. **Historical structured-data error.** Before commit `1c97786` (4 December 2026), `siteUrl()` prefixed the website origin to already absolute Supabase image URLs. Product structured data therefore contained URLs such as `https://sistersflowers.vn/https://vztzjqodazcolxfcljsf.supabase.co/storage/v1/object/public/catalog/...`. Such a URL still redirected and ended in HTTP 404 before this change. The generation of these URLs was fixed on 4 December, but Google can retain previously discovered records until it crawls the pages again. This is the strongest confirmed historical cause; the CSV alone cannot prove that every reported record came from it.
2. **Inconsistent discovery identifiers.** Google's automatically discovered records use product slugs or numbers derived from them. Controlled feeds use stable `SF-…` SKUs and size variants. Before 6 December 2026, product structured data did not include the SKU. Homepage and catalog structured data still omitted it before this change.
3. **Geographic targeting.** 95 reported records target Russia, Ukraine or South Korea. These are also from the automatic website source. The controlled feeds and structured data remain targeted to Vietnam.

## Fixes

- Added permanent redirects from the legacy malformed image URLs to the existing public Supabase catalog images. Only that public catalog bucket is allowed.
- Added the existing SKU to homepage and catalog Product structured data, and made product image URLs in structured data use the canonical public origin.
- Feed generation now reports invalid primary image URLs without removing the product, and omits an invalid additional image while retaining the product and its primary image.
- Added `npm run check:merchant-images`, which downloads all five language feeds, compares identifiers and images, and performs anonymous GET requests to validate each unique image.
- Added unit tests and a daily GitHub Actions workflow, `.github/workflows/merchant-images.yml`, scheduled for 03:30 Vietnam time. Scheduled GitHub workflows run from the default branch after merging.

No product IDs, product URLs, database records, stored images or geographic targeting settings were changed.

## Before and after

| Check | Before | After |
| --- | --- | --- |
| Current controlled feed images | 1,156 / 1,156 working | Feed image URLs unchanged |
| Legacy malformed image URL | 308, then 404 | 308, then HTTP 200 with the original image (local verification) |
| Homepage and catalog structured data | No SKU | Existing SKU present in all five languages (local verification) |
| Automated recurring image audit | None | Unit tests, audit command and daily workflow added |

## Merchant Center administrator actions

1. In Merchant Center, open **Products → Needs attention** and filter by the `sistersflowers.vn` / **Found by Google** source. Open one affected product and confirm the image URL Google recorded.
2. After this change is approved and deployed, refresh the existing controlled product data sources. Do not create duplicate feeds or change existing product IDs.
3. Request a recheck for the broken image issue if Merchant Center offers that option. Google may take several days to update diagnostics.
4. If the duplicate automatically discovered records persist, disable automatic product discovery from the website (**Found by Google**) in Merchant Center settings, keeping the controlled feeds. This is the most direct way to remove the duplicate records and prevent further mismatches.
5. Keep the target country for automatic discovery set to **Vietnam only**, and remove or update the remaining automatic records for Russia, Ukraine and South Korea.
6. Optionally submit `https://sistersflowers.vn/sitemap.xml` again in Google Search Console so Google recrawls the corrected product pages.
