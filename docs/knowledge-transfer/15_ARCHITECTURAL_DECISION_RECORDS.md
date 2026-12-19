# 15 — Architectural Decision Records

These records summarize decisions evidenced by code and merged work. They are not a substitute for founder approval of new changes.

## ADR-001 — Prisma + Supabase Postgres
- Decision: Production data lives in Supabase Postgres, accessed through Prisma.
- Why: SQLite was unsuitable for the hosted multi-user shop.
- Where: `prisma/schema.prisma`, `docs/supabase-migration.md`.
- Valid: yes.

## ADR-002 — Singapore region
- Decision: Move database from Mumbai to Singapore.
- Why: Mumbai was documented as too far for Vietnam latency.
- Valid: yes, unless infrastructure is moved again.

## ADR-003 — Locale-prefixed storefront
- Decision: Public URLs use `/vi`, `/en`, `/ru`, `/ko`, `/zh`.
- Why: SEO and language sharing.
- Valid: yes.

## ADR-004 — Guest checkout stays available
- Decision: Login is optional.
- Why: Reduce purchase friction.
- Valid: yes. #333 adds a choice without forcing registration.

## ADR-005 — ONE BRAND — ONE PRICE
- Decision: Same network price in Da Lat and Da Nang. City controls availability.
- Why: City overrides drifted and caused underpricing risk.
- Where: #318, #325, #328, `src/lib/network-pricing.ts`.
- Valid: yes.

## ADR-006 — Promotions instead of stored sale prices
- Decision: Timed percent overlays, one winner, no stacking, no coupons in this design.
- Why: Replace compare-at sale columns with controlled campaigns.
- Where: #327, `promotions-core.ts`.
- Valid: yes.

## ADR-007 — Server-authoritative delivery fee
- Decision: Checkout recomputes delivery fee; client fee is only compared.
- Why: Prevent underpayment by altering the submitted fee.
- Where: #326, `checkout-delivery.ts`.
- Valid: yes.

## ADR-008 — VietQR with staff confirmation
- Decision: Prepaid QR first; staff marks paid.
- Why: Launch payments without waiting for gateway approval.
- Valid: yes, until an approved automatic rail is activated.

## ADR-009 — Online cash and COD disabled
- Decision: Website checkout does not offer cash or COD.
- Why: Avoid unpaid production and no-shows. Documented in checkout code comments.
- Valid: yes for storefront. Studio intake may still record cash.

## ADR-010 — Manual Grab booking
- Decision: Staff books courier; API later.
- Why: Safer first operations path.
- Valid: yes.

## ADR-011 — Manual content wins over AI
- Decision: Locked/manual product copy is not overwritten by enrichment.
- Valid: yes.

## ADR-012 — Legal seller remains HKD until TNHH exists
- Original decision: Public identity is Hộ kinh doanh Sister Flower.
- Superseded 2026-12-19: TNHH certificate received; public identity is CÔNG TY TNHH SISTERS FLOWERS. See `docs/legal/TNHH_IDENTITY_UPDATE_REPORT.md`.
- Why: Merchant and disclosure must match registry.
- Valid: yes, until official registration and a coordinated update.

## ADR-013 — Staff RBAC
- Decision: Roles viewer, florist, manager, owner, with city scope.
- Why: Shared password was insufficient for studio operations.
- Valid: yes.

## ADR-014 — Sidecar production build
- Decision: Build into `.next.new`, swap only after success.
- Why: Failed builds previously risked taking the site down.
- Valid: yes. Note the short stop/start during swap.

## ADR-015 — Five-locale copy rule
- Decision: Customer and admin strings ship in all five locales together.
- Valid: yes.
