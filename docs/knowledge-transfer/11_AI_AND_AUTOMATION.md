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
