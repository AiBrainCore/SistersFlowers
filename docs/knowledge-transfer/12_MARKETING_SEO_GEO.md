# 12 — Marketing, SEO, and GEO

## Locales

Configured: `vi`, `en`, `ru`, `ko`, `zh`. Default locale: `vi`. Switcher labels are native endonyms.

Translation completeness: dictionaries exist for all five. A full key-by-key completeness audit was not executed. Product fields include En/Vi/Ru/Ko/Zh for names, tags, blurbs, stories, and SEO.

## Technical SEO

| Item | Status | Evidence |
| --- | --- | --- |
| Locale prefixes | Implemented | middleware + routes |
| Canonical / metadata | Implemented | `buildPageMetadata` in `seo.ts` |
| hreflang | Implemented in SEO helpers | verify rendered tags if changing SEO |
| Sitemap | LIVE_VERIFIED 200 | `/sitemap.xml`, single root sitemap for Search Console |
| robots | Historical December 2026 verification | disallowed admin, api, voucher, account, checkout, classic, hero-3d; the latter two now redirect directly to locale home and are crawlable so bots can discover the redirect |
| Product JSON-LD | Implemented | Offer price caveats in pricing audit |
| Local business JSON-LD | Implemented | studio addresses, foundingDate 2020 |
| llms.txt | LIVE_VERIFIED 200 | `/llms.txt` |
| Open Graph | Brand default image | `BRAND.ogDefault` |
| Image alt | Fixed for Bing warning | About, hotels, weddings heroes use localized `heroAlt`. Decorative images keep `alt=""`. See `docs/knowledge-transfer/updates/2026-12-13-image-alt.md` |

## Google

| Surface | Status |
| --- | --- |
| Search Console | Referenced; property verification UNKNOWN |
| Merchant Center | Feed live; account id documented in merchant doc |
| Merchant verification identity | HKD Da Lat |
| Local inventory | Da Nang and Da Lat enabled in code |
| Business Profile Da Lat | Place ID documented; verification state UNKNOWN |
| Business Profile Da Nang | Restored and verified, confirmed by owner on 27 December 2026 |
| GSC product description warnings | Historical issue from empty blurbs |

## Social

| Channel | Status |
| --- | --- |
| Zalo | Contact links by studio phone; optional Zalo login |
| WhatsApp | Overseas contact links |
| Facebook | Separate Da Nang and Da Lat pages |
| Messenger | Deep links from studio contacts |
| TikTok | Brand handle documented |
| Instagram | Link used in mail/workshops; not on contact cards |
| Social APIs | None |

## Campaigns and analytics

- Christmas trees product, occasion, and banner exist.
- Workshops include Christmas events.
- GTM component exists; container configuration UNKNOWN.
- Conversion tracking beyond GTM: UNKNOWN.
- No campaign calendar was found in docs.

## GEO

Studios are distinguished by address, place ID, phones, and city switcher. Network prices are shared. Both stores are included in local inventory.

## Future marketing

Not founder-committed in repo. Reasonable proposals: keep Merchant identity aligned with legal seller, finish blurbs for GSC, and keep promotion prices consistent in structured data.
