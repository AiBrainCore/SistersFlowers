# 19 — Testing and Quality

> Historical December 2026 snapshot. The Shop Bot recommendation tests and
> their old `npm test` entry are retired in the Shop Bot cleanup; checkout
> handoff compatibility has its own `src/lib/checkout-hints.test.ts` test.
> Test counts and past pass totals below are not current acceptance results.

## Automated tests

25 `*.test.ts` files. `npm test` includes 21. Not included:

- `src/lib/catalog-query-style-rose.test.ts`
- `src/lib/mail/order-status-copy.test.ts`
- `src/lib/mail/public-site-url.test.ts`
- `src/lib/product-gallery-images.test.ts`

Covered areas include shop-bot recommendations, network pricing, promotions, pricing acceptance, checkout delivery, payment pricing, VietQR formatting, payment confirm flow, staff roles, staff push, order board, product votes, SEO product meta, HTML lang, dashboard stats, auth next-path, IndexNow, **B2B** (`src/lib/b2b/*.test.ts` — contacts/CSV/campaigns/queue; local DB integration). Legacy long-card printer PDF tests were removed with the retired module; order bill PDF remains separately implemented.

B2B release-readiness re-run (2026-12-16, isolated local Postgres): full `npm test` **225/225**; see `docs/b2b/TEST_RESULTS.md`.

No component tests and no Playwright/Cypress suite were found.

## Commands

- `npm test`
- `npm run lint`
- `npm run build` (requires database; not run in this audit to avoid implying environment writes)

This audit did not re-run the full suite. Recent pricing tests were reported passing during the pricing work; that historical result is not a fresh verification.

## Quality process observed

- Pull requests are the change path.
- Production deploy builds on the VPS.
- Manual founder review happens by merging PRs.
- UI rules require mobile checks at several widths; not automated.

## Gaps

- No CI result was required to declare production healthy in this audit.
- Payment and admin flows lack automated end-to-end coverage.
- Seed is part of production build and previously failed deploys.
