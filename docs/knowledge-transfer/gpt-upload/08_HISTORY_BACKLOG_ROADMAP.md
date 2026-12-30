# GPT upload 08 — history, backlog, roadmap
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 14_PROJECT_HISTORY_AND_TIMELINE.md -->

# 14 — Project History and Timeline

Reconstructed from git history, docs, and PRs. Dates are commit dates unless noted.

| When | Event | Why / notes | Still valid? |
| --- | --- | --- | --- |
| 2026-10-07 | Initial shop commit `3a8fe19` for Vercel testing | First digital storefront | Historical |
| 2026-10-07 | SQLite used for early deploys | Simple bootstrap | Superseded |
| 2026-10-17 | Catalog 2.0, Visual Identity 2.0, immersive hero, 3D PoC | Discovery and brand | Hero evolved; 3D remains experimental |
| 2026-10 onward | Multi-location and addons appear in SQLite migrations | Da Lat plus later Da Nang | Cities remain |
| 2026-11-10 | Postgres init migration | Move off SQLite | Current |
| 2026-11 | Customers auth, email logs, studio orders, journal, size prices, catalog AI, compare-at prices | Commerce expansion | Compare-at later removed |
| 2026-11-18 | Payments V1 design and implementation | VietQR first, staff confirm | Still the live rail |
| 2026-11 | Delivery settings become city-scoped | Different city fee ladders | Still valid; product prices later unified |
| 2026-11 | Supabase Mumbai then Singapore | Latency for Vietnam | Singapore is documented current |
| 2026-11 / later | Mail moved from Zoho to P.A Vietnam | Provider change | Current docs say Zoho retired |
| 2026-12-01 | Product and journal five locales | vi/en plus ru/ko/zh | Current rule |
| 2026-12-08 | Staff users, push, audit log | Replace single admin password model | Current |
| 2026-12-10 | Catalog visual duplicate cleanup | Keep base slugs, 308 redirects | Current |
| 2026-12-11 | ONE PRICE phases #318–#329 | Stop city price drift and client fee trust | Current invariant |
| 2026-12-11 | #317 closed | City sale scrub superseded | Do not merge |
| 2026-12-11 | Production 500 after column drop | Seed wrote dropped city prices; later client import broke build | Fixed by #331/#332 |
| 2026-12-11 | #333 mobile account + guest/member checkout | Registration discoverability | Current |
| 2026-12-11 | #334 shop intro wrap | Mobile horizontal scroll | Current |
| 2026-12-12 | This knowledge transfer audit | ChatGPT project handover | This pack |

## Rejected or superseded approaches

- Per-city sell prices and city overrides.
- Dual Regular/Sale compare-at columns.
- Bulk price panel.
- #317 city sale scrub as the final design.
- Client-trusted delivery fee.
- Online cash/COD.
- WhatsApp as a payment method.
- Franchise model (journal copy).
- SQLite as production database.
- Hostinger as current documented deploy target (README stale; scripts target VPS).

## Lessons learned

- Schema drops must land with seed/scripts updated, or production rebuilds fail and stale builds can query removed columns.
- Server-only modules imported by client components can fail `next build` even when TypeScript passes.
- Deploy should keep serving the previous build when a new build fails.
- Legal entity names in Merchant must match the registered seller.


---

<!-- source: 15_ARCHITECTURAL_DECISION_RECORDS.md -->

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
- Decision: Public identity is Hộ kinh doanh Sister Flower.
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


---

<!-- source: 16_CURRENT_WORK_AND_BACKLOG.md -->

# 16 — Current Work and Backlog

Checked 2026-12-12.

## Active development

No uncommitted application changes were present on the audit branch start. This audit adds documentation only.

Production SHA matched `main` at `c340624`.

## Open pull requests

| PR | Title | Classification | Notes |
| --- | --- | --- | --- |
| #252 | Fix fill-blurbs reading stale DATABASE_URL | IN_PROGRESS / optional ops fix | Not a production runtime path |
| #168 | Enrich only new catalog products by default | IN_PROGRESS, likely conflicts | Needs rebase before merge |
| #5 | Document local SQLite setup for Cloud Agents | DEPRECATED leftover | SQLite is no longer the app database; safe to close after founder confirmation |

No non-PR GitHub issues were returned by the open issues query; open “issues” were these PRs.

## Recently merged, now on main

- #334 shop intro wrap
- #333 mobile account icon and guest/member checkout
- #332 promotions client import split
- #331 seed/deploy outage fix
- #330 Complete Pricing audit doc
- #318–#329 pricing roadmap

## Incomplete features

- payOS activation and webhook verification
- MoMo, ZaloPay, card, PayPal adapters
- E-invoice provider
- Grab API
- Custom bouquet checkout payment
- Legal registration fields and MOIT badge
- Da Nang GBP restoration
- Automatic bank reconciliation
- Inventory and costing

## Production blockers

None observed for browsing or placing the site online. Shop and home returned 200. Payment completion was not tested.

## Known bugs / limitations

- Homepage JSON-LD may not apply promotion discounts.
- Merchant TSV lacks sale price.
- Some public copy still mentions city-specific prices.
- Four unit tests are not in `npm test`.
- `scripts/apply-storefront-payments.mjs` enables cash methods that runtime settings later disable.

## Deferred

- International payment rails
- Social APIs
- 3D hero production capture
- Staging environment

## Founder approvals needed

See file 21. Do not merge #168 or change pricing without review.


---

<!-- source: 17_FUTURE_ROADMAP.md -->

# 17 — Future Roadmap

Proposed only. These are not founder commitments or deadlines.

## Immediate priorities — PROPOSAL

1. Confirm production `ADMIN_SECRET` and `ADMIN_PASSWORD` are set and not fallbacks.
2. Reduce public deploy-log exposure.
3. Keep production SHA aligned with main after each merge.
4. Decide whether to merge or close #252, #168, and #5.
5. Manually verify one VietQR order confirmation path in a controlled test, without exposing customer data.
6. Correct remaining city-price copy if founder agrees it is stale.

## Next 30 days — PROPOSAL

- Rebase or close enrich-only-new work.
- Fix fill-blurbs environment loading if still needed on the Mac workflow.
- Align homepage JSON-LD and Merchant TSV with promotion sale prices.
- Document and test backup restore.
- Fill legal registration fields when certificate details are available.
- Restore Da Nang GBP documents if the business wants local inventory there.

## Next 90 days — PROPOSAL

- payOS only after merchant approval, signature verification, and a live test plan.
- Customer order history improvements for registered users.
- Optional member benefits that were described as news, updates, discounts, and coupons — coupons are currently a non-goal of the pricing roadmap and need a separate decision.
- Operational dashboard for unpaid intents older than 24 hours is partly present via ops alerts; verify staff actually use it.

## Next 6 months — PROPOSAL

- E-invoice provider after legal entity decision.
- Cost and margin tracking.
- Staging environment.
- Rate limiting and tighter tracking-token policy if abuse appears.
- Workshop payment automation if volume requires it.

## Next 12 months — PROPOSAL

- Additional payment rails if overseas card demand is confirmed.
- Grab API only if manual booking becomes the bottleneck.
- Third location only after founder decision; none is approved in repo.

## Long-term vision — PROPOSAL

A two-city handcrafted studio brand with reliable prepaid ordering, consistent network pricing, local promotions, and later company registration. Expansion beyond current studios is not an approved plan in the repository.

## Separation

| Kind | Examples |
| --- | --- |
| Approved and shipped | ONE PRICE, promotions, server delivery fee, VietQR prepaid |
| Work in progress | Open PRs #252, #168 |
| Historical proposals | Payments V1 later rails, Grab API, e-invoice |
| Agent recommendations | Items in this file |
| Unconfirmed ideas | Franchise, extra cities, coupon engine |
