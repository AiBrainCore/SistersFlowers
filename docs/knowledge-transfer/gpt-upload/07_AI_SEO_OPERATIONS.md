# GPT upload 07 — AI, SEO, operations
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 11_AI_AND_AUTOMATION.md -->

# 11 — AI and Automation

## Catalog AI enrichment

- Purpose: vision pass over product images to propose names, taxonomy, SEO, and attributes.
- Entry: `npm run catalog:enrich-ai` → `scripts/enrich-catalog-ai.mjs`.
- Cache: `Product.imageHash` and `ProductAnalysis` avoid repeat vision when the image is unchanged.
- Protection: `contentSource=manual` and `contentLocked` prevent overwrite. Admin save sets manual.
- Models stored: `ProductAnalysis.model`, job `costUsd`.
- Provider: OpenAI, key expected in `secrets/openai.env`. Production key presence UNKNOWN.
- Prompt files and exact model name should be read from the enrich script before changing behavior; this audit did not copy prompts.
- Hallucination controls: never invent stem counts; reject empty/placeholder names is part of open PR #168, not confirmed as fully on main.
- Status: IMPLEMENTED tooling. Last production run UNKNOWN.

## Other catalog automation

- `catalog:fill-blurbs` fills short descriptions. Open PR #252 fixes credential file order.
- `catalog:translate-five` translates catalog copy into five locales.
- Import scripts create products from image folders.

## Shop bot

- Guided recommendation using catalog data, not documented as a live OpenAI chat in the feature files listed (`recommend.ts`, catalog adapter).
- Social greeting docs are paste templates, not API automation.
- Status: implemented on storefront.

## Reviews

- Daily-style sync documented in `docs/guest-reviews.md` using OpenAI web search, without Google Places API.
- Snapshots stored in `GooglePlaceSnapshot`.
- Cron route exists. Schedule and last success: UNKNOWN.

## Recommendations

- Related products and shop bot recommendations are catalog rules, not a separate ML service.

## Costs

- Enrichment jobs record rough `costUsd`.
- Aggregate spend: UNKNOWN.

## Planned agents

No approved autonomous business-agent roadmap was found. Any future agent work is PROPOSAL.

## Manual protection rules for future AI work

- Do not overwrite `contentLocked` or manual product copy.
- Do not invent prices, stem counts, or legal claims.
- Keep five locales in sync when generating customer copy.


---

<!-- source: 12_MARKETING_SEO_GEO.md -->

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
| robots | LIVE_VERIFIED 200 | disallows admin, api, voucher, account, checkout, classic, hero-3d |
| Product JSON-LD | Implemented | Offer price caveats in pricing audit |
| Local business JSON-LD | Implemented | studio addresses, foundingDate 2020 |
| llms.txt | LIVE_VERIFIED 200 | `/llms.txt` |
| Open Graph | Brand default image | `BRAND.ogDefault` |

## Google

| Surface | Status |
| --- | --- |
| Search Console | Referenced; property verification UNKNOWN |
| Merchant Center | Feed live; account id documented in merchant doc |
| Merchant verification identity | HKD Da Lat |
| Local inventory | Feed live; Da Nang store inactive |
| Business Profile Da Lat | Place ID documented; verification state UNKNOWN |
| Business Profile Da Nang | Documented suspended for missing docs |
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

Studios are distinguished by address, place ID, phones, and city switcher. Network prices are shared. Da Nang local inventory should stay inactive until GBP documents are resolved.

## Future marketing

Not founder-committed in repo. Reasonable proposals: restore Da Nang GBP, keep Merchant identity aligned with legal seller, finish blurbs for GSC, and keep promotion prices consistent in structured data.


---

<!-- source: 13_STUDIO_AND_PHYSICAL_OPERATIONS.md -->

# 13 — Studio and Physical Operations

Software evidence only. Floor procedures not observed.

## Order production

1. Shop order arrives unpaid / awaiting payment.
2. Customer pays VietQR.
3. Staff confirms payment in admin.
4. Florist prepares bouquet. Checklist model exists (`FulfillmentChecklist`).
5. Staff may attach finished-order photos (`studio-order-photos.ts`).
6. Delivery is arranged manually; status labels include courier requested (Grab).
7. Pickup orders skip courier fee.

Studio-created orders can start from phone, Zalo, or walk-in, with manual prices and deposit/cash/COD recording.

## Florist responsibilities

Inferred from admin roles: florists work orders, customers, and inquiries for their city scope. Catalog, pricing, and promotions are manager+. This is software authorization, not a written HR policy.

## Pickup and delivery

- Customer chooses delivery or pickup at checkout.
- Delivery fee depends on city settings and distance; some zones are quote-only.
- Staff records Grab booking reference and actual cost separately from the customer fee.
- GrabExpress API: MISSING, intentionally deferred.

## Suppliers, inventory, purchasing, waste

No inventory quantity, supplier, purchase order, or waste module was found. Product availability is boolean per city, not stock counts. UNKNOWN operational practice outside software.

## Printing

- Brother DCP-T430W.
- Long cards 210 × 600 mm, two Legal-size PDF passes.
- Calibration stored in `CardPrintProfile`.
- Print from office computer; no cloud raw printing.
- Physical registration quality: UNVERIFIED.
- Docs: `docs/CARD_PRINT.md`.

## Gift cards and packaging

Handwritten card is an add-on. Print templates live under `public/cards`. Packaging standards: UNKNOWN.

## Workshops

Workshops have sessions, capacity, packages, QR, certificates flags, and partner venues (example: SALA Apartment). Registration creates an order with `source=workshop`.

## Corporate events

Wedding and hotel pages collect inquiries. No event production planner was found.

## Bottlenecks visible in software

- Manual payment confirmation.
- Manual Grab booking.
- Manual delivery quote for some zones.
- Da Nang GBP document gap.
- Single VPS deploy window during restart.
- Printer calibration depends on physical paper checks.

## Hours

Studio opening hours: UNKNOWN in searched sources.
