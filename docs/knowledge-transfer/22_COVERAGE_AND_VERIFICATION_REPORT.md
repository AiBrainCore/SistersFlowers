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
