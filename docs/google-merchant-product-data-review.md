# Google Merchant product data review

Date: 28 December 2026 (Asia/Saigon). This review reads the production catalog and the production feeds. It does not change product rows.

Catalog: 578 published Google Shopping products. 577 have stored colors. Product types: 325 bouquets, 102 baskets, 84 funeral stands, 66 congratulatory stands, 1 Christmas tree. No alcohol products matched the name, blurb, or story search. No artificial-flower or gift-set products were identified. Orchid names in this catalog are cut-flower arrangements, so they stay in Fresh Cut Flowers.

The feed corrects funeral occasions in the generated description only. Database categories stay as they are until the owner approves a catalog change. A fresh photo reanalysis was not run in this review because `OPENAI_API_KEY` was not available in the review environment. The findings below use the stored analysis, names, and attributes already in the catalog. No paid AI request was made.

## Before and after

Production feeds on 28 December 2026, before this change:

| Check | Before | After, from the same catalog facts |
| --- | --- | --- |
| Items per language | 1,230 | 1,230 expected; IDs and prices are unchanged by the generator |
| Unique products | 578 | 578 |
| Local inventory rows | 2,460 | 2,460 expected; `SF-DANANG` and `SF-DALAT` |
| Color coverage | 0 / 578 | 577 / 578 |
| `product_detail` coverage | 0 / 578 | 578 / 578 |
| Empty descriptions | 0 | 0 |
| `structured_description` | 0 | 0, because feed text is assembled by code |
| Google category | Fresh Cut Flowers on every item | Fresh Cut Flowers, except the Christmas tree and the succulent |
| Cross-language fact set | Flower lists could follow each language's text | One fact set for vi, en, ru, ko, zh |
| ID, URL, and price changes | — | 0 in the generator and regression tests |

The Christmas tree `SF-XMAS-TREE` is the product without a stored color. `SF-3937` has a color and no stored flowers.

## Funeral stands

These 7 stands store wedding or another conflicting occasion. The generated feed description uses condolences only.

| SKU | URL | Stored occasions | Problem | Proposed correction | Source |
| --- | --- | --- | --- | --- | --- |
| SF-1776 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1776 | condolences, wedding | Wedding on a funeral stand | Keep condolences; remove wedding after review | Product categories and analysis |
| SF-1786 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1786 | wedding, congratulations | Wedding and congratulations on a funeral stand | Keep condolences | Product categories and analysis |
| SF-1840 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1840 | condolences, wedding | Wedding on a funeral stand | Keep condolences | Product categories and analysis |
| SF-1845 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1845 | condolences, wedding | Wedding on a funeral stand | Keep condolences | Product categories and analysis |
| SF-1846 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1846 | congratulations, wedding | Wedding and congratulations on a funeral stand | Keep condolences | Product categories and analysis |
| SF-1856 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1856 | wedding, romance | Wedding and romance on a funeral stand | Keep condolences | Product categories and analysis |
| SF-1858-2 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1858 | wedding, congratulations | Wedding and congratulations on a funeral stand | Keep condolences | Product categories and analysis |

Five funeral-typed stands have a Vietnamese name that says congratulatory stand: SF-1774, SF-1784, SF-1785, SF-1806, SF-1838.

| SKU | Stored analysis | Names | Feed result | Proposed catalog correction | Confidence |
| --- | --- | --- | --- | --- | --- |
| SF-1806 | congratulations, 0.85 | EN celebration, VI chúc mừng, RU праздничная | Describes a congratulatory stand and lists `product_type_review` | Change type to `stand-congrats` after owner approval | Stored names and analysis agree |
| SF-1774 | congratulations, 0.85 | EN and RU say condolence; VI says chúc mừng | Keeps condolences and lists the conflict | Leave unresolved until a photo review | Names disagree |
| SF-1784 | congratulations, 0.85 | EN and RU say condolence; VI says chúc mừng | Keeps condolences and lists the conflict | Leave unresolved until a photo review | Names disagree |
| SF-1785 | congratulations, 0.85 | EN and RU say condolence; VI says chúc mừng | Keeps condolences and lists the conflict | Leave unresolved until a photo review | Names disagree |
| SF-1838 | congratulations, 0.85 | EN and RU say condolence; VI says chúc mừng | Keeps condolences and lists the conflict | Leave unresolved until a photo review | Names disagree |

## Other records to review

| SKU | URL | Current facts | Problem | Proposed correction | Source |
| --- | --- | --- | --- | --- | --- |
| SF-0391 | https://sistersflowers.vn/vi/shop/basket-img-0391 | Type flower-basket, arrangement flower-box, color green, no flowers | Name says succulent vase; type says basket | Confirm it is a potted succulent before changing the storefront type. The feed category uses Potted Houseplants. | Product name, analysis, attributes |
| SF-3937 | https://sistersflowers.vn/vi/shop/bouquet-img-3937 | Color pink; no stored flowers | Name says rose bouquet, but no flower fact is stored | Staff should confirm the flowers. The feed does not infer roses from the name. | Product name, empty analysis flowers |
| SF-XMAS-TREE | https://sistersflowers.vn/vi/shop/decorated-christmas-tree | Christmas category; no colors; content locked | Not a cut-flower product | Feed category uses Plants > Trees. Leave color empty. | Product type |
| SF-1865 | https://sistersflowers.vn/vi/shop/stand-funeral-img-1865 | Flowers: chrysanthemum. English and Russian names say chrysanthemum wreath; Vietnamese name says white carnation | Name translation disagrees with the stored flower | Correct the Vietnamese name after owner approval. The feed uses the stored flower. | Product names and stored analysis, confidence 0.85 |

## More than three colors

Google accepts one primary color and up to two more. These 26 products store four or five colors. All 26 already have a stored `dominantColor`. The feed puts that dominant color first, then the next stored colors, and keeps the full color list in the catalog. Five of the 26 did not previously store the dominant color first, including SF-0934. The same three Merchant colors are used in every language.

## Category proposals

| Products | Current feed category | Proposed category | Applied in this change |
| --- | --- | --- | --- |
| SF-XMAS-TREE | Fresh Cut Flowers | Home & Garden > Plants > Trees | Yes, in the feed only |
| SF-0391 | Fresh Cut Flowers | Home & Garden > Plants > Indoor & Outdoor Plants > Potted Houseplants | Yes, in the feed only |
| SF-1780, SF-1794, SF-1799, SF-1819, SF-1823, SF-1827, SF-1833, SF-1834, SF-1865 | Fresh Cut Flowers | Home & Garden > Decor > Wreaths & Garlands | No. Names say wreath, product type says funeral stand. Staff must confirm. |
| Cut orchid bouquets and stands | Fresh Cut Flowers | Fresh Cut Flowers | No change. These are cut flowers, not potted orchids. |

No other published Shopping product is typed as a potted plant, succulent, or Christmas tree.

## Language consistency

Flower lists previously depended on words found in each language's product text. The generator now uses the same stored flower, color, and occasion slugs for every language. Storefront blurbs and SEO descriptions are unchanged. Product JSON-LD keeps the storefront description so it matches the landing page. Its offer currency stays VND and its shipping country stays VN for every language.

## What this change does not do

- It does not rewrite production catalog rows.
- It does not change Google Ads or Merchant Center country settings. Feed shipping, when present, stays Vietnam and VND. Language feeds are not separate sales countries.
- It does not translate a missing product name. That product stays out of the affected language feed and is listed in admin.
