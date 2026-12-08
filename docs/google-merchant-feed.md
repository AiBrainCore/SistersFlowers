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
- Checkout test SKU `SF-TEST` is never exported
- **No `excluded_destination`** — referencing `Free_local_listings` / `Local_inventory_ads` while those destinations are off in Merchant Center caused **Invalid destination [excluded_destination]**. Turn destinations on/off in GMC (or rely on the local inventory feed below).

## Free local listings (Vietnam)

Vietnam supports Free local listings. Manual inventory entry is **not** supported — use the scheduled local inventory feed.

### Store codes (must match GBP)

| Studio | `store_code` | Google Place ID | Local feed |
|--------|--------------|-----------------|------------|
| Da Lat | `SF-DALAT` | `ChIJD3G8K7YTcTERRCQM8wSngQc` | **Active** (HKD / docs) |
| Da Nang | `SF-DANANG` | `ChIJR3OPOi4ZQjERSv5_hslH2oQ` | **Off** — GBP suspended, missing docs |

Only **active** stores are exported. Claiming local stock for a suspended Da Nang location is a common **Shopping misrepresentation** trigger. Re-enable `SF-DANANG` in `local-inventory.ts` only after GBP is verified.

Set `SF-DALAT` on the linked Da Lat Business Profile in Merchant Center. Do **not** push Free local listings for Da Nang until docs are approved.

### Local inventory feed columns

Each row: `store_code`, `id` (same as primary item id), `availability`, `quantity` (synthetic `5` when in stock — studio flowers, not warehouse units), `price`, `pickup_method=buy`, `pickup_sla=same day`.

Rows are built from each city’s primary feed items so IDs and city prices stay aligned.

### Merchant Center checklist

1. Link **Da Lat** GBP only for local; set store code `SF-DALAT` (leave Da Nang out of local until unsuspended)
2. Merchant business address / verification = HKD Da Lat (not Da Nang as HQ)
3. Primary product data source → Free local listings on only if inventory feed is live for Da Lat
4. Add supplemental **Local product inventory** → scheduled fetch of the local inventory XML (daily)
5. Do **not** re-add `excluded_destination`; do **not** enable local for suspended Da Nang
6. Wait 24–48h; fix store-code / missing-inventory diagnostics

## Names / Misrepresentation — interim (HKD → TNHH)

Do **not** rename legal entity in code or Merchant verification until **TNHH Sisters Flowers** is officially registered.

| Layer | Use now (truth) | After TNHH registers |
|-------|-----------------|----------------------|
| Product feed `brand` | `Sisters Flowers` (trade brand — keep) | same |
| Website trade name | Sisters Flowers | same |
| Legal / footer / MST docs | Hộ kinh doanh **Sister Flower**, MST `044192008767`, Da Lat address | update `src/lib/legal-seller.ts` + Merchant business docs together |
| Merchant “Business name” for verification | Match **current** HKD papers (Sister Flower) | switch to TNHH Sisters Flowers |
| Merchant registered address | HKD Da Lat studio address | TNHH registered address |
| GBP store names | Sisters Flowers Shop (ĐN + ĐL) — OK as storefront | keep; link both |

Until TNHH lands: fix feeds, inventory, store codes, shipping, returns — **not** the Sister/Sisters legal string. That gap is known and temporary; inventing “TNHH Sisters Flowers” in Merchant before the registry reply is what creates misrepresentation risk.

## Admin

`/admin/shopping` — feed health, primary + local inventory URLs, settings, per-product include/exclude, validation issues.

## Merchant Center setup (online Shopping)

1. Products → Feeds → Add primary feed → Scheduled fetch
2. Country: **Vietnam**, language: **Vietnamese**, currency: **VND**
3. Paste the XML URL for the city you advertise
4. Fetch schedule: daily (or more often)
5. Configure shipping / free delivery rules in Merchant Center (or optional flat VND in admin settings)
6. Fix diagnostics from Admin → Google Shopping → Validation issues

## Ops

- Migration: `20261124074006_google_merchant_feed`
- After deploy, confirm feed headers `X-Merchant-Items` / `X-Merchant-Issues` and local inventory `X-Local-Inventory-Rows`
