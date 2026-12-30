<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Production infrastructure (permanent)

- The live sistersflowers.vn application runs on **SUPER DATA VPS**, not Hostinger.
- App directory: `/var/www/sisters-flowers`; runtime secrets: server-only `.env` (never print or commit values); systemd service: `sisters-flowers.service`.
- Deployment follows `scripts/deploy-production.sh` from GitHub main. Never assume that a PR merge is non-production, and do not restart or deploy without owner approval.

## Five locales (always)

Customer-facing and admin UI copy must ship in **vi / en / ru / ko / zh** together. See `.cursor/rules/i18n-five-locales.mdc`. Never add a string in only one language.

## Permanent business and geographic constraints

- Sisters Flowers is one brand and one catalog platform with separate business entities: Da Nang is **CÔNG TY TNHH SISTERS FLOWERS**, and Da Lat remains the existing household business **Hộ kinh doanh Sister Flower**. Do not merge, deactivate, or reassign those entities or stores.
- Physical stores: **Da Nang (`SF-DANANG`)** and **Da Lat (`SF-DALAT`)**.
- Target country: **Vietnam only**.
- Supported languages: **Vietnamese, English, Russian, Korean and Chinese** (`vi`, `en`, `ru`, `ko`, `zh`).
- Currency: **VND**.
- Delivery and pickup must follow existing city-specific business rules.
- Language must never determine the target country.
- Google Merchant uses one combined online feed and one local inventory feed per language, each covering both cities. See `docs/google-merchant-feed.md`.
- Catalog processing is AI-first, human-by-exception. AI analysis, translation, and the Merchant fact resolver run for new and changed products. Staff may correct results, but a florist review is not required for every product. Only unresolved conflicts stay in admin.
- Merchant descriptions, colors, and product details are generated from one catalog fact set for every language. Do not infer flowers, colors, or occasions from a translated product name. A staff attribute counts as confirmed only when an admin save stored confidence 1 on a manual or locked product. AI confidence is stored below 1. New, imported, duplicated, and edited products use the same resolver on the next feed request. Missing locale copy is queued for the existing translation flow and is not published under another language's name. Do not mass-edit production catalog rows or change Google Ads settings without owner approval.
