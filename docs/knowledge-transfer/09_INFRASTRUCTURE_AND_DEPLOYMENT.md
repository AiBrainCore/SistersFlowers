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
| Provider | SUPER DATA VPS (not Hostinger) | Current deployment configuration |
| TLS | HTTPS works; certificate issuer/expiry not inspected | LIVE_VERIFIED HTTPS; cert details UNKNOWN |
| Node version | UNKNOWN | not exposed |

## Current runtime configuration

The SUPER DATA VPS stores the application at `/var/www/sisters-flowers` with server-only `.env` permissions 600 and the `sisters-flowers.service` systemd unit. Verified 2026-12-30: service active, website HTTP 200 after authorized restart. Store only variable names in documentation, never secret values.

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
- Mailboxes: `info@` for general/admin/B2B; `orders@` for internal order and payment alerts plus customer order mail. Both branches share `orders@`.
- `EMAIL_ENABLED` production value: UNKNOWN.
- Send success: UNKNOWN.

## Cron

- Deploy cron is documented in `scripts/enable-autodeploy.sh`.
- Review and notification cron schedules on the server: UNKNOWN.
- Cron endpoints require `CRON_SECRET`.
- B2B queue drain (when deployed): `GET/POST /api/cron/b2b-queue` — same Bearer auth; still blocked by emergency stop / `B2B_EMAIL_ENABLED` until R5.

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
