# Google Merchant Center product feed

Account: [Merchant Center overview](https://merchants.google.com/mc/overview?a=5905263409) (`a=5905263409`).

## Feed URLs (production)

| Format | URL |
|--------|-----|
| XML primary (recommended) | `https://sistersflowers.vn/feeds/google-merchant.xml?city=danang&lang=vi` |
| XML primary Da Lat | `https://sistersflowers.vn/feeds/google-merchant.xml?city=dalat&lang=vi` |
| TSV primary | `https://sistersflowers.vn/feeds/google-merchant.txt?city=danang&lang=vi` |
| XML **local inventory** | `https://sistersflowers.vn/feeds/google-local-inventory.xml?lang=vi` |
| TSV local inventory | `https://sistersflowers.vn/feeds/google-local-inventory.txt?lang=vi` |

Query params (primary):

- `city` — `danang` \| `dalat` (prices + city availability)
- `lang` — `vi` \| `en` (title / description / size labels)

## What the primary feed exports

- Published products with **Google Shopping** enabled (`Product.googleShopping`, default on)
- Bouquet size ladder → separate items (`SKU-sm`, `SKU-md`, `SKU-lg`) sharing `item_group_id` = SKU
- Non-ladder types → one item per SKU
- Required Google fields: `id`, `title`, `description`, `link`, `image_link`, `availability`, `condition`, `price` (`N VND`), `brand`, `identifier_exists=no`, `google_product_category`, `product_type`
- Descriptions keep the shop blurb, then add type, flower species, contents / wrapping, occasion, and size when the catalog has them. This applies to every feed item, not only products Merchant Center has already flagged. Storefront product copy is unchanged.
- Checkout test SKU `SF-TEST` is never exported
- **No `excluded_destination`** — referencing `Free_local_listings` / `Local_inventory_ads` while those destinations are off in Merchant Center caused **Invalid destination [excluded_destination]**. Turn destinations on/off in GMC (or rely on the local inventory feed below).

## Free local listings (Vietnam)

Vietnam supports Free local listings. Manual inventory entry is **not** supported — use the scheduled local inventory feed.

### Store codes (must match GBP)

| Studio | `store_code` | Google Place ID | Local feed |
|--------|--------------|-----------------|------------|
| Da Lat | `SF-DALAT` | `ChIJD3G8K7YTcTERRCQM8wSngQc` | **Active** |
| Da Nang | `SF-DANANG` | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` | **Off** — Business Profile still Suspended |

Only **active** stores are exported. Claiming local stock for a suspended Da Nang location can trigger Shopping misrepresentation.

Set `SF-DALAT` on the verified Da Lat Business Profile. Set `SF-DANANG` only after the Da Nang profile shows Verified.

Primary product links still include `?city=` for online Shopping. Each item also has `link_template` with `?store_code={store_code}` so a local listing opens the matching studio page. `store_code` overrides `?city=` and the `sf_city` cookie. An unknown code shows a studio choice and does not claim the cookie city’s availability. Store codes are not shown to customers.

Example Da Lat landing page (after deploy): `https://sistersflowers.vn/vi/shop/{slug}?store_code=SF-DALAT`

Da Nang pages recognize `SF-DANANG`, but Da Nang local inventory stays off while that Business Profile is Suspended. Do not turn on Da Nang local listings from this change, and do not change live Merchant Center settings until the owner reviews the deployed page.

### Local inventory feed columns

Each row: `store_code`, `id` (same as primary item id), `availability`, `quantity` (synthetic `5` when in stock — studio flowers, not warehouse units), `price`, `pickup_method=buy`, `pickup_sla=same day`.

Rows are built from each city’s primary feed items so IDs and city prices stay aligned.

### Merchant Center checklist

1. Link the Da Lat Business Profile for local; set store code `SF-DALAT`. Leave Da Nang out of local while its profile is Suspended
2. Merchant business address / verification = the registered TNHH address
3. Primary product data source → Free local listings on when the Da Lat inventory feed is live
4. Add supplemental **Local product inventory** → scheduled fetch of the local inventory XML (daily)
5. Do **not** re-add `excluded_destination`; do **not** enable local for suspended Da Nang
6. After Da Nang shows Verified, set store code `SF-DANANG` and turn that store back on in `local-inventory.ts`
7. Wait 24–48h; fix store-code / missing-inventory diagnostics

## Names / Misrepresentation — interim (HKD → TNHH)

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
