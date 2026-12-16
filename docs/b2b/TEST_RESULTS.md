# B2B release readiness — test results

**When:** 2026-12-16 (Asia/Ho_Chi_Minh / Asia/Saigon)  
**Branch:** `cursor/b2b-contacts-1ff1` (local; no push)  
**Database:** isolated local Postgres `127.0.0.1/sisters_indexnow_test` only — **not** production.

## Full project suite (`npm test`)

```
# tests 225
# suites 88
# pass 225
# fail 0
# skipped 0
```

Includes shop bot, payments, pricing, checkout delivery, promotions, cards, SEO, staff roles, IndexNow, **all** `src/lib/b2b/*.test.ts`, mail BCC, animation studio tests.

## B2B-focused subset

```bash
npx tsx --test --test-concurrency=1 \
  src/lib/b2b/*.test.ts \
  src/lib/mail/send-bcc.test.ts \
  src/lib/staff-roles.test.ts
```

```
# tests 18
# pass 18
# fail 0
```

(Previous Cursor note of 17/17 was B2B-only before the interval-safety assertion was added.)

### Notable B2B cases

| Suite | Coverage |
| --- | --- |
| `b2b v2 campaigns + queue` | Approve snapshots, emergency stop blocks drain, mock drain with **clock** at min interval 30s, cancel leftovers |
| `b2b send + consent integration` | Consent/suppression gates, mock send |
| `b2b interval safety` | `B2B_MIN_INTERVAL_SECONDS === 30` |
| `b2b csv` / template / access | Import parse, hotel-intro, owner gate |
| `send-bcc` | B2B path can disable team BCC |

## TypeScript

```bash
npx tsc --noEmit
→ exit 0 (clean)
```

## Lint

```bash
npm run lint
→ pre-existing repo errors remain in unrelated files (cart/location context hooks, etc.)
→ B2B export link fixed to next/link; templates list omit-render cleaned
```

No new B2B blocking lint introduced for release readiness scope.

## Build (isolated local DB)

```bash
npx prisma generate
NODE_OPTIONS='--max-old-space-size=1536' npx next build --webpack
→ success; routes include /admin/b2b-contacts/* and /api/cron/b2b-queue
```

`prisma migrate deploy` against local test DB: **no pending migrations** (B2B migrations already applied).

## Cron authentication (HTTP, local)

Server with `CRON_SECRET` set on port 3021:

| Request | Result |
| --- | --- |
| No / wrong Bearer | `401` `{ error: "unauthorized" }` |
| Valid Bearer + emergency stop ON | `200` `{ ok: true, stopped: true, count: 0, reason: "emergency_stop" }` |

Server without `CRON_SECRET` (port 3020): `503` `cron_not_configured`.

## Interval regression fix

| Before | After |
| --- | --- |
| Min interval lowered to **1s** so a sleep-based test could pass | Min restored to **30s**; V2 test uses `setB2bNow` / `advanceB2bNow` |

## UI acceptance

Local app: `http://127.0.0.1:3020` (send disabled, emergency stop ON).

Screenshots (desktop + mobile) in `/opt/cursor/artifacts/` and mirrored under `artifacts/b2b/ui/`:

| Surface | Files |
| --- | --- |
| Overview | `b2b-ui-overview-{desktop,mobile}.png` |
| Contact detail | `b2b-ui-contact-detail-*.png` |
| CSV import | `b2b-ui-import-*.png` |
| Compose / template preview | `b2b-ui-compose-preview-*.png` (+ `b2b-ui-template-preview-*.png` HTML) |
| Campaigns + create | `b2b-ui-campaigns-*.png` |
| Campaign detail / queue statuses | `b2b-ui-campaign-detail-*.png` |
| Analytics | `b2b-ui-analytics-*.png` |
| Sending history | `b2b-ui-history-*.png` |
| Suppression | `b2b-ui-suppression-*.png` |
| Emergency stop / settings | `b2b-ui-emergency-*.png` |

Walkthrough video: `/opt/cursor/artifacts/b2b-ui-walkthrough-desktop.webm` (not committed).

Compose requires `?messageId=` (draft); bare `/compose` correctly 404s.

## Not run against production

No production DB URL, no real SMTP, no DNS changes, no push/PR.
