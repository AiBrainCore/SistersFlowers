# 06 — Security and Operational Readiness

Read-only review. No intrusive production tests.

## Findings that affect growth

| Priority | Item | Why it matters before sales growth |
| --- | --- | --- |
| P0 | Confirm admin secret and bootstrap password are not fallbacks | Session forgery risk if defaults are active |
| P0 | Restrict public deploy log output | Operational detail is publicly readable |
| P0 | Confirm database backup and a restore test | Growth increases the cost of data loss |
| P0 | Walk through order plus VietQR confirmation | Revenue depends on this path |
| P1 | Rate limiting | Login, checkout, vouchers, and registration are abuse targets |
| P1 | Staging environment | Avoid testing commercial changes only on production |
| P1 | CI checks for lint, tests, and build | Catch regressions before deploy |
| P1 | End-to-end checkout tests | Protect the purchase path |
| P1 | Migration safety | Current build runs `prisma migrate deploy` before `next build` succeeds |
| P1 | Staff city isolation tests | Branch growth must not leak the other city’s orders |
| P2 | Uptime and error monitoring | Detect outages faster than customer reports |
| P2 | Performance | Large sitemap and feeds are slow but not the first commercial blocker |

## Deployment risk

Production build applies migrations before the new application build finishes. If the build then fails, schema may already have changed while the previous app keeps serving. The 2026-12-11 outage showed that a failed build can leave the live app incompatible with the migrated schema. Future commercial features should keep schema changes backward compatible with the running version, or separate migration from compile.

## Payment reconciliation

VietQR is confirmed by staff. There is no bank-statement match. International cards are not live. Payment activation is out of scope for this planning phase.

## Customer data

Orders store buyer and recipient contact details. Retention, export, and deletion rules are not documented as an operating procedure. Marketing automation should wait for that rule.

## Test coverage

Unit tests cover pricing, payments helpers, and several admin calculations. There is no browser end-to-end suite. Four unit test files are outside `npm test`.
