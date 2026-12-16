# 16 — Current Work and Backlog

Checked 2026-12-12; B2B note updated 2026-12-16 (Asia/Saigon).

## Active development

### B2B contacts + campaigns (local branch — awaiting Albert)

- Branch: `cursor/b2b-contacts-1ff1` (**no push / PR / deploy** until Albert approves R2+)
- V1+V2 implemented locally: contacts, CSV, templates, campaigns, Postgres queue, emergency stop, interests, analytics
- Release readiness (R1): interval floor restored to 30s + injectable clock; full suite 225/225 on isolated local DB; SMTP still off; emergency stop ON
- Docs: `docs/b2b.md`, `docs/b2b/B2B_V1_V2_ACCEPTANCE_REPORT.md`, `RELEASE_CHECKLIST.md`, `OPERATOR_GUIDE.md`, `TEST_RESULTS.md`
- Next after approval: R2 GitHub PR → R3 prod deploy **without** real send → R4 mail/legal → R5 controlled mailbox → R6 commercial use
- V3 CRM / quotes / 3D manufacturing: **deferred** until real B2B demand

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
