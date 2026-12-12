# 10 — Security and Risk Register

No intrusive tests were run against production. Findings are from source review and public responses.

## Critical

None confirmed. Two items become Critical **if** production is using code fallbacks:

| ID | Finding | Why not confirmed Critical |
| --- | --- | --- |
| S1 | `ADMIN_SECRET` falls back to `"dev-secret"` | Production env not readable |
| S2 | Legacy `ADMIN_PASSWORD` falls back to a documented default used only for owner bootstrap | Production env not readable; bootstrap path still in code |

If those env vars are unset on the VPS, treat S1 as Critical immediately.

## High

| ID | Finding | Evidence | Status |
| --- | --- | --- | --- |
| S3 | Public deploy health returns log tail | `GET /api/deploy` | LIVE_VERIFIED endpoint is public |
| S4 | No rate limiting found | Search of source for rate limit | FACT absence in app code; nginx limits UNKNOWN |
| S5 | Order pay/track pages authorized only by token | `order/pay/[token]`, `order/track/[token]` | FACT |
| S6 | Price/delivery tampering is mitigated server-side | reprice + mismatch codes | Mitigation present; residual risk if a path skips reprice |
| S7 | Service role key used for storage and auth admin | `catalog-storage.ts`, `supabase/admin.ts` | Acceptable if server-only; leakage would be Critical |

## Medium

| ID | Finding | Evidence |
| --- | --- | --- |
| S8 | Cron secret accepted as query parameter | cron route comments |
| S9 | No RLS policies in repo | migrations/docs |
| S10 | Staff city scope exists; enforcement completeness per query not fully proven | `staff-roles.ts` cityScope |
| S11 | Voucher check has no observed throttle | `actions/vouchers.ts` |
| S12 | Deploy secret comparison is timing-safe, but secret length is small in this environment’s injected value — production secret strength UNKNOWN | route uses timingSafeEqual |
| S13 | Journal HTML depends on sanitizer | isomorphic-dompurify |
| S14 | Legal disclosure incomplete (registration fields) | legal-seller.ts |
| S15 | Bank account details exist in an ops script | do not copy; restrict repo access |
| S16 | Customer PII stored on Order and Customer | expected; retention policy UNKNOWN |

## Low

| ID | Finding |
| --- | --- |
| S17 | `X-Powered-By: Next.js` header exposed |
| S18 | Deprecated shared-password helper remains |
| S19 | Public feeds reveal catalog and prices (intentional) |
| S20 | robots disallow is not access control |

## Controls present

- Staff passwords hashed with scrypt.
- Admin cookie httpOnly, sameSite lax, secure in production.
- Server-side checkout price and delivery validation.
- HTML sanitization dependency for journal content.
- Role gates on admin sections.
- Staff audit log model.
- Timing-safe deploy secret compare.
- payOS webhook fails closed.

## Customer data protection

Privacy page exists. Data export/delete workflow for customers: UNKNOWN. Backups of personal data: UNKNOWN.

## Dependency vulnerabilities

`npm audit` was not run, to avoid implying a production change. Dependency CVE status: UNKNOWN. ESLint 9.39.5 is logged as deprecated during deploy; that is a tooling warning, not itself a vulnerability verdict.

## Incident history

- 2026-12-11 shop/home HTTP 500 after pricing migration and failed rebuild. Availability incident, not a confirmed breach.
- Earlier deploy issues around static assets and VAPID are referenced by later fix commits. Full incident log on VPS was not read.

## AuthZ notes

Customers can view their account when signed in. Guest orders are reachable by tracking token. Admin paths require staff session. Shopping settings are owner-only. Florist can work orders and customers; catalog mutations require manager.
