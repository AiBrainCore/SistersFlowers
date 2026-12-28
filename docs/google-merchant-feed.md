# Google Merchant Center product feed

Account: [Merchant Center overview](https://merchants.google.com/mc/overview?a=5905263409) (`a=5905263409`).

## Business constraints

Sisters Flowers sells only in **Vietnam**, currently in **Da Nang (`SF-DANANG`)** and **Da Lat (`SF-DALAT`)**. Da Nang orders belong to **CÔNG TY TNHH SISTERS FLOWERS**. Da Lat orders belong to the existing household business **Hộ kinh doanh Sister Flower**. The shared catalog and Merchant feeds do not merge those entities. All prices are **VND**. Supported languages are Vietnamese, English, Russian, Korean, and Chinese. Language never determines the target country. Delivery and pickup follow existing city-specific rules.

See [geographic targeting audit](google-merchant-geographic-audit.md) for the 27 December 2026 findings and the Merchant Center administrator procedure.

## Feed URLs (production)

Use five primary online feeds and five supplemental local inventory feeds, one of each per language. Every feed includes both Da Nang and Da Lat.

| Language | Primary XML (recommended) | Local inventory XML |
|---|---|---|
| Tiếng Việt | `https://sistersflowers.vn/feeds/google-merchant.xml?lang=vi` | `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=vi` |
| English | `https://sistersflowers.vn/feeds/google-merchant.xml?lang=en` | `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=en` |
| Русский | `https://sistersflowers.vn/feeds/google-merchant.xml?lang=ru` | `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=ru` |
| 한국어 | `https://sistersflowers.vn/feeds/google-merchant.xml?lang=ko` | `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=ko` |
| 简体中文 | `https://sistersflowers.vn/feeds/google-merchant.xml?lang=zh` | `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=zh` |

TSV alternatives use `google-merchant.txt` and `google-local-inventory.txt` with the same `lang` parameter.

The existing Merchant Center source **PRODUCTS SOURCE 2** uses `https://sistersflowers.vn/feeds/google-merchant.xml?city=danang&lang=vi`. Keep this source and its URL. This legacy URL, and other legacy primary URLs containing `city=danang` or `city=dalat`, now return the combined feed for both cities. Product IDs remain unchanged. Renaming the source's display name does not require recreating it.

Product reviews: `https://sistersflowers.vn/feeds/google-product-reviews.xml`. See [product reviews feed](google-product-reviews-feed.md) for eligibility, product matching, and Merchant Center setup.

### Languages

All five languages use the same product IDs. Links open the product page in the feed language. A product available at the same price in both cities links to its general product page, which respects the visitor's selected city. A product available in only one city links to that city. If city-specific promotions differ, the primary feed retains the Da Nang price and links to Da Nang; local inventory contains each city's own price and promotion. Existing `custom_label_0` values are retained for products available in Da Nang; Da Lat-only products use `dalat`.

Migration `20261226181000_correct_catalog_translations` corrects existing Russian, Korean, and Simplified Chinese product names, descriptions, and stories. It updates only fields whose stored text still matches the reviewed original, preserving later admin edits. The same corrected catalog text is used by the feeds and the storefront.

In Merchant Center, keep existing data sources and add one primary source for each additional language, targeting Vietnam with currency VND. Use feed label **A**, matching **PRODUCTS SOURCE 2**, and set the matching language. For each language, add one local inventory source with that same language and feed label, scheduled daily. If a Russian, Korean, or Chinese product name is missing, that product is omitted from that language's feeds and reported in `/admin/shopping`.


Query params (primary):

- `city` — optional legacy parameter; public primary feeds include both cities
- `lang` — `vi` \| `en` \| `ru` \| `ko` \| `zh` (title / description / size labels)

## What the primary feed exports

- Published products with **Google Shopping** enabled (`Product.googleShopping`, default on)
- Sized products (bouquets and Christmas trees) → one item for the smallest offered size, normally `SKU-sm` at the Small price, with `item_group_id` = SKU. `link` and `link_template` include `size=sm`, so the product page opens with that size selected and its structured data shows the same price. Customers can still choose a larger size on the page. Medium and Large variants are not exported.
- Non-ladder types → one item per SKU
- Required Google fields: `id`, `title`, `description`, `link`, `image_link`, `availability`, `condition`, `price` (`N VND`), `brand`, `identifier_exists=no`, `google_product_category`, `product_type`
- Descriptions are generated from the shared catalog facts: product type, flowers, colors, occasions, packaging, and size. The short SEO description is not used. Storefront product copy and SEO descriptions are unchanged.
- `color` uses up to three colors. The stored AI `dominantColor` is placed first, then the remaining stored colors. The catalog keeps every stored color. `product_detail` repeats flowers, occasions, and packaging in XML and TSV. Packaging is omitted from every language when it cannot be localized for all five languages. Feed descriptions are assembled by code from those facts, so they stay in `description` rather than `structured_description`. Google requires `structured_description` with `digital_source_type=trained_algorithmic_media` only when the description text itself was created by generative AI. Do not submit both attributes.
- A feed language uses only that language's product name. A missing name omits the item and queues translation. The feed does not fall back to Vietnamese or English.
- A new, imported, duplicated, or edited product uses the same fact resolver on the next feed request. Changing a color does not re-run image analysis. A missing Russian, Korean, or Chinese name omits that language and is listed in `/admin/shopping`. Catalog saves also refresh the feed routes; the public CDN cache can still serve the previous feed for up to 15 minutes.
- A funeral stand is described for condolences even when the catalog also stores another occasion. The conflict is listed in `/admin/shopping` and is not rewritten in the database by the feed.
- Christmas trees use `Home & Garden > Plants > Trees`. A product named as a succulent with no stored flowers uses the potted-houseplant category. Other category proposals stay in the review report until the owner approves them.
- Checkout test SKU `SF-TEST` is never exported
- **No `excluded_destination`** — referencing `Free_local_listings` / `Local_inventory_ads` while those destinations are off in Merchant Center caused **Invalid destination [excluded_destination]**. Turn destinations on/off in GMC (or rely on the local inventory feed below).

## Free local listings (Vietnam)

Vietnam supports Free local listings. Manual inventory entry is **not** supported — use the scheduled local inventory feed.

### Store codes (must match GBP)

On 27 December 2026 the owner confirmed that Google reinstated the Da Nang Business Profile and that both physical stores are verified. The administrator set the Da Nang store code in Google Business Profile.

| Studio | `store_code` | Google Place ID | Address | Local feed |
|--------|--------------|-----------------|---------|------------|
| Da Lat | `SF-DALAT` | `ChIJD3G8K7YTcTERRCQM8wSngQc` | 27T Đường Thi Sách, Cam Ly - Đà Lạt | **Active** |
| Da Nang | `SF-DANANG` | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` | 53 Lương Nhữ Hộc, Phường Hòa Cường, Đà Nẵng | **Active** |

Identifiers serve different purposes:

- **Store code** — merchant-defined, case-sensitive code in Google Business Profile. Local inventory and `link_template` use this value.
- **Google Place ID** — identifies the listing in Google Maps and structured data. It is not submitted as `store_code`.
- **Business Profile location ID** — Google's internal `accounts/…/locations/…` resource. The application does not store or use this ID; verify it in the owner's Google account if needed.
- **Merchant Center account ID** — `5905263409`, shared by both stores.

Only active stores whose city is open are exported. A missing availability record means the product is available, matching the storefront. A product marked unavailable in a city is omitted from that city's local inventory. The combined primary feed includes a product if it is available in at least one open city.

Primary product links include `?city=` when the product is available in only one city or when city-specific prices differ. Each item also has `link_template` with `?store_code={store_code}` so a local listing opens the matching studio page. `store_code` overrides `?city=` and the `sf_city` cookie. An unknown code shows a studio choice and does not claim the cookie city’s availability.

Examples:
- `https://sistersflowers.vn/vi/shop/{slug}?store_code=SF-DANANG`
- `https://sistersflowers.vn/vi/shop/{slug}?store_code=SF-DALAT`

### Local inventory feed columns

Each row: `store_code`, `id` (same as primary item id), `availability`, `price`, `pickup_method=buy`, `pickup_sla=same day`, plus `sale_price` and `sale_price_effective_date` when that city has an active promotion.

Flowers are made to order. The optional `quantity` attribute is omitted because the system stores only boolean city availability. Pickup at either studio is free. Customers can choose pickup at checkout, and the site advertises same-day pickup.

Rows are built from each city’s primary feed items so IDs and city prices stay aligned. The same local feed is compatible with Free local listings and Local inventory ads; enabling paid ads remains a separate owner decision. Primary and local TSV feeds include the same promotional prices as XML.

Duplicate IDs within a primary feed are removed and reported in `/admin/shopping`. The same product ID in two different stores is expected in local inventory.

A local inventory row needs a matching product in the primary data source used by Merchant Center. The combined primary feed includes products available in either city. `/admin/shopping` reports any local inventory item missing from the combined primary feed.

### Automatic updates

Every feed request reads the current catalog. Responses may be cached for 15 minutes, with stale-while-revalidate for one hour. Merchant Center must fetch the existing URLs on a daily schedule (or more often). The application does not push data through the Merchant API. Sale price effective dates stop a promotion from applying after its end time between fetches.

### Merchant Center checklist

1. In Merchant Center `5905263409`, open **Settings → Access and services → Connected services** and confirm both Google Business Profiles are linked. Add only a missing profile.
2. Confirm the existing Business Profile store codes: Da Nang `SF-DANANG`, Da Lat `SF-DALAT`.
3. Keep the existing working primary product data source **PRODUCTS SOURCE 2**. Its existing URL now serves both cities. Use one combined primary source per language and feed label **A**.
4. Keep **Free listings** enabled. Set the existing primary source to use product data for **local and online stores**, with **Free local listings** enabled.
5. Keep the existing supplemental **Local product inventory** source pointing to `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=vi`, with a daily scheduled fetch. Its language and feed label must match the primary source. Create it only if it does not exist.
6. If using store-specific product pages, confirm that Merchant Center is approved for that feature and that `link_template` is recognized.
7. Do not re-add `excluded_destination`.
8. Fetch the primary source first, then the local inventory source. Check processing results and **Products → Needs attention** after 24–48 hours.

Official attribute references: [description](https://support.google.com/merchants/answer/6324468), [color](https://support.google.com/merchants/answer/6324487), [product detail](https://support.google.com/merchants/answer/9218260), and the [product taxonomy](https://www.google.com/basepages/producttype/taxonomy.en-US.txt). Catalog conflicts found on 28 December 2026 are listed in [the product data review](google-merchant-product-data-review.md).

## Product-data deploy and rollback

This feed change does not migrate or rewrite catalog rows. Production deploy still needs owner approval.

1. Review the pull request, `/admin/shopping`, and the five language feeds on staging.
2. After approval, merge and deploy. Keep the existing Merchant Center data sources and URLs.
3. After the CDN cache expires, confirm each language feed still has the same product IDs, VND prices, and store codes, and that `color` and `product_detail` are present.
4. If Merchant Center rejects the new attributes, revert the deploy. The previous feed descriptions, IDs, and prices return without a database restore.
5. Do not change Google Ads settings or rewrite funeral, succulent, or wreath catalog rows as part of this deploy.

## Production activation plan

Production changes require the owner's approval.

1. Record the current Merchant Center data sources, URLs, languages, feed labels, destinations, and diagnostics. Keep all existing data sources.
2. Confirm both Business Profiles are verified and linked to Merchant Center `5905263409`, and that Merchant Center shows `SF-DANANG` and `SF-DALAT`. Google recommends waiting 24 hours after linking or changing a store code before uploading inventory.
3. Review the PR on staging. Check `/admin/shopping` and both XML and TSV feeds.
4. After owner approval, merge and deploy. No database migration is required.
5. After deployment and cache expiry, confirm the local inventory headers show `X-Local-Inventory-Stores: 2`. With the 578-product catalog, expect 1,156 rows: 578 per store.
6. In Merchant Center, update the existing primary source, wait for processing, then update the existing local inventory source.
7. Check that both stores' products are processed, online Free listings remain active, and there are no invalid store code, duplicate ID, price, or availability errors.
8. If local diagnostics fail, revert this change and redeploy with owner approval, then refetch the existing local source. This restores the previous Da Lat-only local feed without deleting Merchant Center data sources.

## Names / Misrepresentation

TNHH is registered (certificate 16/12/2026). Website legal identity is updated in `src/lib/legal-seller.ts`. Merchant Center / GBP still need **manual** owner updates.

| Layer | Use now |
|-------|---------|
| Product feed `brand` | `Sisters Flowers` (trade brand — keep) |
| Website trade name | Sisters Flowers |
| Legal / footer / MST docs | **CÔNG TY TNHH SISTERS FLOWERS**, MST `0402369164`, HQ 53 Lương Nhữ Hộc, Đà Nẵng |
| Merchant “Business name” for verification | Match TNHH papers (owner action — not done by this repo) |
| Merchant registered address | TNHH registered Da Nang HQ |
| GBP store names | Sisters Flowers Shop (ĐN + ĐL) — keep as storefronts |

## Admin

`/admin/shopping` — feed health, primary + local inventory URLs, settings, per-product include/exclude, validation issues.

`/admin/reviews` — approve written bouquet reviews. Approved reviews are published at `https://sistersflowers.vn/feeds/google-product-reviews.xml` for Merchant Center → Reviews → product reviews. Star-only votes are not in that feed. Google needs at least 50 approved written reviews before Shopping star ratings can show.

## Merchant Center setup (online Shopping)

1. Products → Feeds → Add primary feed → Scheduled fetch
2. Country: **Vietnam**, language: **Vietnamese**, currency: **VND**
3. Paste the XML URL for the city you advertise
4. Fetch schedule: daily (or more often)
5. Configure shipping / free delivery rules in Merchant Center (or optional flat VND in admin settings)
6. Fix diagnostics from Admin → Google Shopping → Validation issues

## Google Customer Reviews

Online shop orders use the same Merchant Center account (`5905263409`) for Da Nang and Da Lat. The survey opt-in is rendered on the post-checkout pages (`/checkout/success`, `/order/pay/[token]`, `/order/track/[token]`) only when the order is a website order with a buyer email, a `YYYY-MM-DD` delivery date, and a matching tracking token. Studio orders and the checkout test SKU are excluded. The floating store widget is not added, because it would cover the Ivory launcher.

Enable the Google Customer Reviews add-on and accept the program agreement in Merchant Center before the opt-in can collect ratings.

## Ops

- Migration: `20261124074006_google_merchant_feed`
- After deploy, confirm feed headers `X-Merchant-Items` / `X-Merchant-Issues` and local inventory `X-Local-Inventory-Rows`

## Previous Merchant Center diagnostics

| Previous issue | Repository fix | Status of generated data on 27 December 2026 |
|---|---|---|
| Missing local inventory data on every product (#156) | Local inventory feed added in #240 | Da Lat had 1,230 local rows. Enabling Da Nang adds the other 1,230. |
| Invalid destination `[excluded_destination]` (#240) | Removed `excluded_destination` from primary feeds | Still absent from all primary and local feeds. |
| Short product descriptions (#412) | Added flower, contents, occasion, and size details | Minimum description length: 162 characters in Vietnamese, 184 in English. |
| Store-specific landing pages (#419) | Added `link_template` | Both stores' production landing pages open the correct city. |

Actual Merchant Center processing results require access to the Merchant Center account. These checks cover the data served by the website.
