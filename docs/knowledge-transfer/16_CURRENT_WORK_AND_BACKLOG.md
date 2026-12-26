# 16 — Current Work and Backlog

Checked 2026-12-12; B2B note updated 2026-12-16 (Asia/Saigon).

## Active development

### B2B contacts + campaigns

- Merged #392; R3 on production with SMTP off / emergency stop ON
- V3 CRM / quotes / 3D manufacturing: **deferred** until real B2B demand

### Order workflow simplification (local branch — awaiting Albert)

- Branch: `cursor/order-workflow-simplify-1ff1` (**no push / PR** until Albert OK)
- Remove mandatory Accept; manual create + verified payment → Waiting; keep Making/Ready/Delivered/Cancel
- `productionDate` + Work plan vs Deliveries calendar; Today/Tomorrow label fix
- Report: `docs/orders/ORDER_WORKFLOW_SIMPLIFICATION_REPORT.md`

No uncommitted application changes were present on the original audit branch start (2026-12-12). That audit added documentation only.

Production SHA matched `main` at `c340624` (as of 2026-12-12 audit).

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
- Confirm Da Nang local inventory in Merchant Center after the restored profile is deployed (owner confirmed restoration on 27 December 2026)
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
