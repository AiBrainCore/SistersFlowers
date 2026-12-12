# GPT upload 06 — infrastructure and security
Combined for ChatGPT project upload. Original audit files are preserved in docs/knowledge-transfer/.


---

<!-- source: 09_INFRASTRUCTURE_AND_DEPLOYMENT.md -->

# 09 — Infrastructure and Deployment

## Production match — 2026-12-12

| Item | Value | Label |
| --- | --- | --- |
| GitHub main SHA | `c3406242a41738f7505c818f06860e385124d12d` | FACT |
| VPS git SHA | same, from deploy log “Already up to date” | LIVE_VERIFIED |
| Build ID | `ZENSvrSAlX6GPYcCQDmJF` | LIVE_VERIFIED |
| Static dir | present | LIVE_VERIFIED |
| Public host | sistersflowers.vn and www | LIVE_VERIFIED |
| DNS A | `45.117.171.54` | LIVE_VERIFIED |
| HTTP stack | nginx/1.18.0 (Ubuntu), Next.js | LIVE_VERIFIED headers |
| App bind | 127.0.0.1:3000 behind nginx | FACT from prior deploy log |
| Service | `sisters-flowers.service` | FACT from prior deploy log |
| OS hostname in logs | Temp-Ubuntu | FACT from prior deploy log |
| Provider | Superdata VPS in deploy script comments; README still says Hostinger | FACT comments; README stale |
| TLS | HTTPS works; certificate issuer/expiry not inspected | LIVE_VERIFIED HTTPS; cert details UNKNOWN |
| Node version | UNKNOWN | not exposed |

## Pipeline

1. Merge to `main`.
2. Cron `*/3 * * * *` runs deploy script, or webhook `POST /api/deploy`.
3. Script fetches `origin/main`, rebuilds only when git moved, force mode, or missing artifacts.
4. Build output goes to `.next.new`.
5. On success, service stops, `.next` swaps, service starts. On failure, live `.next` stays.
6. Failed start restores previous `.next`.

## Database and storage

- Supabase Postgres, documented Singapore pooler host pattern `aws-0-ap-southeast-1.pooler.supabase.com`.
- Transaction pooler for runtime; session/direct for migrations.
- Storage bucket `catalog`.
- Backups: Supabase platform backups are UNKNOWN from this audit. No backup script inventory was verified on the VPS.

## Email

- Documented SMTP host: `mail9234.maychuemail.com` (P.A Vietnam).
- Mailboxes documented: info@ and orders@ at sistersflowers.vn.
- `EMAIL_ENABLED` production value: UNKNOWN.
- Send success: UNKNOWN.

## Cron

- Deploy cron is documented in `scripts/enable-autodeploy.sh`.
- Review and notification cron schedules on the server: UNKNOWN.
- Cron endpoints require `CRON_SECRET`.

## Monitoring and logs

- Deploy log path: `/var/log/sisters-flowers-deploy.log`, tail exposed by public deploy health.
- Application metrics/APM: MISSING in repo.
- Uptime monitoring: UNKNOWN.

## Staging

- No separate staging URL was found. PROPOSAL only if later required.
- Local development historically used SQLite; current schema is Postgres.

## Rollback

- Deploy script restores previous `.next` if the service fails to start.
- Git revert plus redeploy is the code rollback path.
- Database migrations are not automatically reversed. Column drops are destructive; rollback would need a restore or a forward migration.

## Costs

Infrastructure invoices and monthly cost: UNKNOWN.

## Single points of failure

- One VPS.
- One production database project.
- Manual staff confirmation for VietQR.
- SMTP provider.
- DNS/TLS on the same host.

## SSH and VPS internals

SSH was not available in this audit environment. Process list, disk, firewall, fail2ban, and certificate files were not inspected. Limitation recorded in coverage report.


---

<!-- source: 10_SECURITY_AND_RISK_REGISTER.md -->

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
