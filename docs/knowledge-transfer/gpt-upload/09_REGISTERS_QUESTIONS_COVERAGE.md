# GPT upload 09 — registers, questions, coverage
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 18_INTEGRATIONS_REGISTER.md -->

# 18 — Integrations Register

Count: **18**.

| ID | Integration | Purpose | Status | Config verified? |
| --- | --- | --- | --- | --- |
| I1 | Supabase Postgres | Primary database | DEPLOYED_UNVERIFIED connectivity from app; site pages that read catalog returned 200 | Credentials not inspected |
| I2 | Supabase Auth | Customer login | IMPLEMENTED | Google/Zalo enablement UNKNOWN |
| I3 | Supabase Storage | Catalog/journal/order/workshop files | IMPLEMENTED | Bucket policy UNKNOWN |
| I4 | VietQR image API | Payment QR images | LIVE_VERIFIED method selectable; QR render UNVERIFIED | Account verification inferred |
| I5 | payOS | Future automatic payments | PARTIALLY_IMPLEMENTED, not activated | Production keys UNKNOWN |
| I6 | P.A Vietnam SMTP | Transactional email | IMPLEMENTED_NOT_CONFIGURED status UNKNOWN in prod | Send not tested |
| I7 | OpenAI | Catalog enrichment and review search | IMPLEMENTED tooling | Key presence UNKNOWN |
| I8 | Google Merchant feeds | Shopping listings | LIVE_VERIFIED feed HTTP 200 | Merchant account acceptance UNKNOWN |
| I9 | Google local inventory | Local stock feed | LIVE_VERIFIED HTTP 200; Da Nang inactive | |
| I10 | Google Business / Maps | Place links and reviews | PARTIALLY_IMPLEMENTED | Da Nang suspended per code comments |
| I11 | Google Tag Manager | Analytics | IMPLEMENTED component | Container ID UNKNOWN |
| I12 | Web Push / VAPID | Staff alerts | IMPLEMENTED | Prior deploy log said keys present |
| I13 | Zalo OAuth | Customer login | IMPLEMENTED_NOT_CONFIGURED or UNKNOWN | UI may show Zalo soon |
| I14 | Google OAuth | Customer login | IMPLEMENTED; enablement UNKNOWN | |
| I15 | Zalo / WhatsApp / Facebook / TikTok / Instagram links | Contact channels | Links only | |
| I16 | GitHub | Source and deploy trigger | LIVE_VERIFIED main is pulled by VPS | |
| I17 | Let's Encrypt or host TLS | HTTPS | LIVE_VERIFIED HTTPS; issuer UNKNOWN | |
| I18 | Brother DCP-T430W | Card printing | Offline operational tool | Calibration UNVERIFIED |

Not integrations: Grab is manual. MoMo app may pay a VietQR, but there is no MoMo merchant API.


---

<!-- source: 19_TESTING_AND_QUALITY.md -->

# 19 — Testing and Quality

## Automated tests

25 `*.test.ts` files. `npm test` includes 21. Not included:

- `src/lib/catalog-query-style-rose.test.ts`
- `src/lib/mail/order-status-copy.test.ts`
- `src/lib/mail/public-site-url.test.ts`
- `src/lib/product-gallery-images.test.ts`

Covered areas include shop-bot recommendations, network pricing, promotions, pricing acceptance, checkout delivery, payment pricing, VietQR formatting, payment confirm flow, staff roles, staff push, order board, product votes, SEO product meta, HTML lang, dashboard stats, cards PDF, auth next-path.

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


---

<!-- source: 20_DOCUMENTATION_CONFLICTS.md -->

# 20 — Documentation Conflicts

| Topic | Older / conflicting source | Current evidence | Treat as |
| --- | --- | --- | --- |
| Hosting | README says Hostinger | Deploy scripts and logs target VPS `/var/www/sisters-flowers` | README stale |
| Geography | README says Da Lat storefront | Two studios in contacts and legal disclosure | README stale |
| Languages | README and UI rule mention EN/VI | Five locales in config and dictionaries | Older docs stale |
| Default locale | Early setup note said `/` redirects to `/en` | `defaultLocale` is `vi` | Older note stale |
| Database | PR #5 documents SQLite bootstrap | Prisma provider is PostgreSQL | PR #5 obsolete |
| Mail | Payments V1 docs say Zoho works | `docs/auth-and-email.md` says Zoho retired | Payments docs stale on mail |
| Staff auth | Payments audit says single admin password | StaffUser roles exist | Audit snapshot stale |
| Checkout handoff | Payments audit mentions WhatsApp handoff | Storefront checkout is prepaid VietQR | Audit snapshot stale |
| City prices | Catalog AI doc, merchant doc, journal seed, and shop copy mention city prices | ONE PRICE code and schema | Copy/docs stale |
| Grand size | Catalog AI doc says keep Grand prices | `priceGrand` dropped | Doc stale |
| Staff mail language | i18n rule says staff emails always Vietnamese; auth doc says studio alerts English | `mailStaffLocaleForCustomer` uses vi or en by customer locale | Rules disagree; code is the runtime fact |
| Brand year | Mail layout `MAIL_BRAND_SINCE = 2000` | Footer and JSON-LD use 2020 | Conflict; legal founding year UNVERIFIED |
| Cash defaults script | `apply-storefront-payments.mjs` enables COD/cash | Runtime forces those methods off for online checkout | Script stale relative to runtime |
| Payments checklist | VietQR items unchecked | Live methods endpoint shows VietQR selectable | Checklist not updated |
| UI orange token | Rule cites `#C24712` | CSS `--citrus` is `#b0542c` | Token drift |
| Facebook URL | `.env.example` optional `sistersflowers92` | Studio contacts use city pages | Example may be stale |
| Da Nang opening | Journal seed says preparing to open | Contacts treat Da Nang as an operating studio | Seed copy may be historical narrative |
| Hosting comments | `next.config.ts` still mentions Hostinger Node plans | Current deploy is VPS | Comment stale |

Preserve these documents as history. Do not “fix” them during knowledge transfer unless a later approved docs task says so. This audit did not rewrite existing docs.


---

<!-- source: 21_OPEN_QUESTIONS_FOR_FOUNDER.md -->

# 21 — Open Questions for the Founder

These are unresolved. Do not invent answers.

1. Who are the legal owners and operators, and who may approve production, pricing, and legal-name changes?
2. What is the household business registration number, issue date, and issuing authority?
3. What is the current status of TNHH Sisters Flowers registration?
4. When should e-invoicing start, and which licensed provider?
5. Is MOIT online-sales notification completed, and should the badge be published?
6. What documents are missing for Da Nang Google Business Profile, and is restoration a priority?
7. Are Google Search Console and Merchant Center fully verified, and who owns those accounts?
8. Should member benefits include newsletters, discounts, or coupon codes? Coupons were out of scope for the completed pricing roadmap.
9. Should custom bouquet inquiries become payable checkout orders?
10. Should gift and partner add-ons return to the storefront?
11. Is payOS still desired after merchant approval?
12. Are card payments required for overseas customers, or is VietQR plus bank apps sufficient?
13. What is the refund policy in operations when payment policy says no refunds after confirmation?
14. Should studio hours be published?
15. What backup retention and restore owner should be documented?
16. Should #252 and #168 be finished, and should #5 be closed?
17. Is a staging environment required before larger payment changes?
18. What customer-data retention period applies to orders and inquiries?
19. Should public deploy logs remain accessible?
20. Are infrastructure costs and domain renewal records kept outside the repo?
21. Is “Thu Tinh” an internal studio name that should appear in business context?
22. Should Da Lat and Da Nang remain the only cities for the next planning period?
23. Which social accounts are official, including the older Facebook URL in env examples?
24. Should staff notification language stay bilingual by customer locale, or always Vietnamese?
25. What constitutes an accepted production smoke test after pricing or payment changes?


---

<!-- source: 22_COVERAGE_AND_VERIFICATION_REPORT.md -->

# 22 — Coverage and Verification Report

Audit date: 2026-12-12. Coverage is measured against discovered repository artifacts, not against unknown external systems.

## Metrics

| Check | Covered | Denominator | Notes |
| --- | --- | --- | --- |
| Prisma models documented | 47 | 47 | All model names listed in file 06 |
| `page.tsx` routes mapped to modules | 62 | 62 | Grouped in route inventory and module list |
| `route.ts` handlers mapped | 28 | 28 | API, auth, feeds, robots, llms, mcp card |
| Server action files reviewed by inventory | 13 | 13 | 72 exported actions counted |
| Docs directory files reviewed | 18 | 18 existing before this pack | Plus README, AGENTS, CLAUDE, rules |
| Open PRs compared to backlog | 3 | 3 | #252, #168, #5 |
| Integrations registered | 18 | 18 discovered | File 18 |
| Modules in inventory | 55 | 55 discovered | File 05 and JSON |
| Production pages probed | 16 | not all 62 pages | Home, shop, checkout, account, contact, workshops, journal, custom, admin login, sitemap, robots, llms, feeds, deploy, payment methods |
| Database rows inspected | 0 | n/a | No production DB credentials used |
| Authenticated admin screens | 0 | 32 admin pages | Login page only |
| Locales visually checked | 1–2 | 5 | vi homepage and en shop probed |

Do not claim 100% operational coverage. Code and route discovery is high; live behavior coverage is partial.

## Comparisons

- Module inventory covers storefront, admin, payments, catalog tooling, and hidden surfaces found in routes and libraries.
- Undocumented functionality relative to old README is large: admin, payments, workshops, five locales, promotions. Those exist in code even when README omits them.
- Historical docs conflict with current code; listed in file 20.
- Repository state matches production git SHA according to deploy log. Built asset identity is the VPS build ID, which is not the git SHA.
- Open PRs are recorded in the backlog.

## Missing from Rexfel migration

Rexfel conversation history was not present in this workspace. Decisions known only from those conversations, if any, are missing unless they were encoded in code, commits, or docs. This pack reconstructs decisions from repository evidence.

## Inaccessible sources

| Source | Limitation |
| --- | --- |
| VPS SSH, systemd internals, nginx config files, cert files | No SSH access |
| Production database and Supabase dashboard | No usable DB URL; dashboard not used |
| Supabase MCP | Previously declined; not required for this read of code |
| GitHub project boards | Not available / not found |
| GitHub Actions history | Not required for VPS deploy; not fully enumerated |
| Founder mailbox, bank portal, Merchant console, Search Console | No access |
| Customer records | Intentionally not accessed |
| Rexfel chat archive | Not in workspace |
| npm audit / dependency CVE database | Not run |

## Information that cannot be verified

- Live price values and whether any product still has inconsistent network prices.
- Whether historical orders were unchanged after price edits.
- SMTP delivery success.
- Backup restore success.
- Staff account inventory.
- Actual paid order volume.
- Certificate expiry.
- Whether fallback admin secrets are unused in production.

## Safety confirmation

Application source was not modified except for adding `docs/knowledge-transfer/` documentation. Production, database, pricing, configuration, and infrastructure were not changed. No migrations were executed by this audit. No integrations or payment methods were activated.


---

<!-- source: 25_CHANGELOG_AND_HANDOVER_PROTOCOL.md -->

# 25 — Changelog and Handover Protocol

## This baseline

- Date: 2026-12-12
- Module: knowledge transfer
- Purpose: establish ChatGPT project context
- Files: `docs/knowledge-transfer/*`
- Commit/PR: created by the audit branch; see the pull request that adds this directory
- Deployment: documentation only; not required for production behavior
- Production verification: site SHA matched main before docs were added

## Protocol after future development

For every significant change, append an entry here or in a dated file under `docs/knowledge-transfer/updates/` with:

- Date
- Module
- Business purpose
- Files changed
- Commit and PR
- Architecture decisions
- Tests
- Deployment status
- Production verification
- New risks
- Remaining work
- Roadmap changes

## Incremental transfer to ChatGPT

1. Do not repeat the full audit for ordinary changes.
2. Upload only the new update note plus any changed register rows.
3. If a decision changes an invariant, also update `23_CHATGPT_MASTER_CONTEXT.md` and the relevant domain file.
4. If pricing, payments, legal identity, or deploy architecture changes, refresh files 03, 07, 08, or 09.
5. Keep secrets and customer data out of updates.
6. Mark deployment separately from merge. A merged PR is not live until the VPS SHA matches and the affected page is checked.

## Suggested update template

```
Date:
Module:
Business purpose:
Files:
Commit / PR:
Decision:
Tests:
Merged:
Deployed SHA:
Production check:
Risks:
Remaining:
Roadmap:
```

## When to repeat a full audit

- Database provider or host change
- Legal entity change
- Payment rail activation
- Pricing model change
- Major incident
- More than a quarter of modules changed since this baseline

CI automation for this protocol is intentionally not implemented.
