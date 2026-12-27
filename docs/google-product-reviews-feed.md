# Google Merchant Center product reviews feed

Feed URL: **https://sistersflowers.vn/feeds/google-product-reviews.xml**

One public XML feed contains approved written reviews in all supported languages. It is generated from the database on request and may be cached for 15 minutes, with stale-while-revalidate for up to one hour. The response header `X-Product-Review-Count` shows the number of exported reviews. The same URL is shown in `/admin/reviews`.

## Data sources

| Module | Storage | Included in this feed |
| --- | --- | --- |
| Written product reviews | `ProductReview` | Yes, only reviews with status `approved` for published products, with a rating from 1 to 5 and non-empty text. |
| Product likes and star votes | `ProductVote` and product rating aggregates | No. |
| Google Business and homepage store reviews | `GooglePlaceSnapshot`, `src/lib/guest-reviews.ts` | No. |
| Google Customer Reviews opt-in | `src/lib/google-customer-reviews.ts` | No. |

Visitors submit written reviews through `/api/products/review`. New reviews are `pending` until staff approve them in `/admin/reviews`. Pending and hidden reviews are excluded. The feed preserves the stored review text, rating, and creation timestamp, including low ratings.

The stored `locale` records the language of the page on which the visitor submitted the review. Visitors can write in a different language. The feed retains this stored value and does not translate or rewrite the review.

## Product matching

Reviews belong to a product, and the database does not record which size the reviewer purchased. The feed therefore attaches each review to all exported variants of that product:

- `sku`: the existing product SKU.
- `offer_ids`: the exact `id` values exported by the combined Merchant product feed, such as `SF-0018-sm`, `SF-0018-md`, and `SF-0018-lg`, or the plain SKU for a product without sizes.
- `item_group_ids`: the Merchant product feed's `item_group_id`.
- `brands`: the brand configured for the Merchant product feed.

If an approved review belongs to a published product that is not currently exported in the Merchant product feed, the review retains its SKU, brand, and product URL without adding offer IDs. No GTIN or MPN is invented for handmade products.

The optional `review_country` field describes the reviewer's country. It is omitted because the website does not collect that information. The shop itself sells only in Vietnam, in Da Nang and Da Lat.

## Audit on 27 December 2026

The production database contained **6 written product reviews**, all approved, for 6 published products included in Google Shopping. There were no pending or hidden reviews. Five of those products had size variants; the previous feed listed only their parent SKU.

Separately, the database contained 1,526 product votes, including 1,519 star ratings and 37 likes. These votes are not written product reviews and do not count toward the Product Ratings minimum.

The website does not verify that a reviewer purchased the product. Staff should approve only genuine customer reviews, including negative ones, and hide reviews written by employees or containing personal information.

Google requires at least **50 product reviews** across all products before Product Ratings can appear. With 6 reviews, the shop needs at least **44 more genuine written product reviews**. Do not supplement the feed with store reviews or star votes.

## Merchant Center configuration

1. Open Merchant Center account `5905263409`.
2. Open **Products & Store → Reviews → Product reviews**. If prompted, join Product Reviews.
3. Select **Manage product review sources → Add product reviews**.
4. Select **Add product reviews from a file → Enter a link to your file**.
5. Enter `https://sistersflowers.vn/feeds/google-product-reviews.xml`.
6. Set the fetch frequency to **daily**. No username or password is required.
7. Select **Continue**, then check **Latest update** for processing errors.

Create only one product reviews source for this URL. Google's initial review usually takes 2–4 weeks. The feed must be fetched at least monthly and should always contain the complete set of reviews.

## Validation

```bash
curl -sS https://sistersflowers.vn/feeds/google-product-reviews.xml -o /tmp/product-reviews.xml
curl -sSL http://www.google.com/shopping/reviews/schema/product/2.5/product_reviews.xsd -o /tmp/product_reviews.xsd
xmllint --noout --schema /tmp/product_reviews.xsd /tmp/product-reviews.xml
```

## Official Google documentation

- [Product Ratings eligibility](https://support.google.com/merchants/answer/14549080?hl=en)
- [Product Ratings policies](https://support.google.com/merchants/answer/6098512?hl=en)
- [Submit product reviews](https://support.google.com/merchants/answer/14620160?hl=en)
- [Product Review Feeds XML schema](https://developers.google.com/product-review-feeds/schema)
