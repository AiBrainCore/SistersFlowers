# 03 — Sales and Marketing Audit

## Analytics

| Item | Status | Evidence |
| --- | --- | --- |
| GTM bootstrap | IMPLEMENTED | `src/lib/gtm.ts` default container `GTM-W8CLFD5Z`; empty env disables it |
| GTM actually published / GA4 linked | UNKNOWN | Container configuration was not inspected |
| Ecommerce events | MISSING in app code | No `add_to_cart`, `begin_checkout`, or `purchase` pushes found |
| Purchase attribution | MISSING | Orders do not store campaign source |
| UTM tracking | MISSING | No UTM fields on Order or Customer |
| Online vs studio orders | PARTIALLY_IMPLEMENTED | `Order.source`: shop, studio, workshop |
| Zalo and phone attribution | PARTIAL | Studio orders exist; channel detail is not a dedicated field |
| Google Merchant | DEPLOYED | Feeds exist; account performance UNKNOWN |
| Google Business Profile | PARTIAL | Place IDs exist; Da Nang documented as suspended | Update 27 December 2026: owner confirmed Da Nang was restored; see `docs/google-merchant-feed.md`. |
| SEO and structured data | IMPLEMENTED | Sitemap, robots, JSON-LD; organic results UNKNOWN |
| Abandoned checkout | MISSING | No saved checkout draft or recovery flow |
| Customer segmentation | MISSING | Customer list and search only |
| Marketing consent | PARTIAL | Email suppression and unsubscribe exist; checkout marketing consent is not a dedicated stored choice |
| Search Console | UNKNOWN | Not verified |

## Commercial implication

The site can be measured only after analytics events and campaign parameters are defined. Until then, conversion rate, CAC, and campaign ROI cannot be calculated from the application database.

## Near-term planning, not build

December work can still be commercial: Christmas offer clarity, stock readiness, and preparation for Tết, Valentine’s Day, and 8 March. Content should answer a buying need and lead to an order. Mass low-quality AI articles are not recommended.

## Seasonal calendar to plan against

| Period | Occasion |
| --- | --- |
| December | Christmas and New Year |
| January–February | Tết |
| 14 February | Valentine’s Day |
| 8 March | International Women’s Day |
| May | Mother’s Day, confirm local date used by the business |
| June–August | Tourism, events, hotels |
| September | Autumn collections and B2B outreach |
| 20 October | Vietnamese Women’s Day |
| 20 November | Vietnamese Teachers’ Day |
| Year-round | Birthdays, weddings, anniversaries |
