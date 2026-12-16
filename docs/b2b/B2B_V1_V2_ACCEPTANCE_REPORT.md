# Sisters Flowers B2B — V1 + V2 local acceptance report

**Date:** 2026-12-16 (Asia/Saigon)  
**Branch:** `cursor/b2b-contacts-1ff1` (local only)  
**Push / PR / deploy / production DB / DNS:** **not done** (await Albert)

## What was delivered

### V1 (audited + fixed)
- Owner-only `/admin/b2b-contacts` (auth before data load)
- Contacts, CSV preview/import/export, consent + suppression
- `hotel-intro-vi` v1 (approved wording/design preserved)
- Individual draft → preview (stored HTML) → confirm → mock `TESTED`
- `disableTeamBcc` on B2B send path; order mail untouched
- Consent evidence required for GRANTED/REVOKED; enum validation
- Suppression shown on contact/compose UI

### V2
- **Campaigns** `/admin/b2b-contacts/campaigns` — create, approve (immutable snapshots), start/pause/cancel
- **Postgres queue** `B2bCampaignRecipient` with atomic claim + lease
- **Cron** `GET/POST /api/cron/b2b-queue` (CRON_SECRET)
- **Emergency stop** `B2bSendControl` (default ON, independent of campaign status)
- **Interests** multi-select per contact (flowers, 3D, gifts, …)
- **Segments** extended (hotel/resort/corporate/event/retail/floristry/3d/…)
- **Template registry** (not hardcoded only in campaign code)
- **Analytics** `/admin/b2b-contacts/analytics` (counts; no open/click tracking)
- Docs: `docs/b2b.md`, `docs/b2b/*`

## Migrations (local test DB only)
- `20261216120138_b2b_contacts`
- `20261216130000_b2b_v2_campaigns_queue`

## Tests (release readiness re-run)

Full suite (`npm test`): **225/225 pass** on isolated local DB.  
B2B-focused subset: **18/18 pass** (was 17 before interval-safety assertion).  
`tsc --noEmit`: clean.  
Isolated `next build --webpack`: success (includes `/api/cron/b2b-queue`).

See `docs/b2b/TEST_RESULTS.md`.

## Screenshots
- Template: `/opt/cursor/artifacts/b2b-hotel-intro-desktop.png`, `…-mobile.png`
- Admin UI: `/opt/cursor/artifacts/b2b-ui-*.png` (overview, contact, import, campaigns, analytics, emergency stop, …)

## Architecture gates (real SMTP)
1. `B2bSendControl.emergencyStop === false`
2. `B2B_EMAIL_ENABLED=1`
3. `B2B_MAIL_ADAPTER=smtp`
4. Consent GRANTED + not suppressed
5. Campaign approval fingerprint still matches (campaign path)

## Release readiness (R1) — risk review

| Risk | Finding |
| --- | --- |
| Interval min weakened for tests | **Fixed.** Floor restored to **30s**. Tests use injectable `b2bNow` / `advanceB2bNow`. Default interval remains **120s**. |
| 17/17 tests only B2B? | Full `npm test` run: **225/225**. B2B subset now **18/18**. |
| Cron auth / VPS | Same Bearer/`?secret=` pattern as other crons. Missing secret → 503; bad → 401; OK + stop → `{ stopped: true }`. |
| Claim/lease / crash | `queued`→`claimed`→`sending`; expired **`sending` → `unknown`** (no auto-retry). Pre-SMTP stop/consent recheck. Duplicate event → `unknown`. |
| Global daily limits | `countSentTodaySaigon` across all campaigns + per-campaign `dailyLimit`; env `B2B_GLOBAL_DAILY_LIMIT` (default 80); Asia/Saigon day bounds. |
| Emergency stop | Blocks claim/drain and rechecked immediately before SMTP; transactional mail untouched (`disableTeamBcc` only on B2B). |
| DB migrations | Additive `B2b*` tables; compatible with existing schema on local migrate deploy. |
| Production send | Still **off**; emergency stop **ON**. |

## Remaining blockers before production enable
| Blocker | Owner |
| --- | --- |
| DKIM / mail auth check | Albert / ops |
| VN advertising-email compliance (consent + subject tag) | Albert + legal |
| TNHH / MST `0402369164` vs other entity notes — template unchanged pending written approval | Albert |
| Explicit enable of emergency stop OFF + env flags | Albert |
| Push / PR / VPS deploy | Albert after review |

## Intentionally not built (V3+)
Full CRM, quotes/contracts, cost margins, 3D manufacturing orders, AI BI — extension points only (`B2bContact` + interests + template registry).

## How to review locally
```bash
git checkout cursor/b2b-contacts-1ff1
# isolated DB migrate only
npx prisma migrate deploy
npm run dev
# open /admin/b2b-contacts as owner
```

## Related docs
- `docs/b2b/RELEASE_CHECKLIST.md`
- `docs/b2b/OPERATOR_GUIDE.md`
- `docs/b2b/TEST_RESULTS.md`
