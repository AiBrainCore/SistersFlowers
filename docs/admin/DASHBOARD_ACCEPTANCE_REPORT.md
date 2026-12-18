# Dashboard role isolation — acceptance report

**Branch:** `cursor/dashboard-role-isolation-1ff1`  
**Date:** 2026-12-18 (Asia/Saigon)  
**Status:** Local implementation complete — awaiting Albert push/PR approval

## Acceptance criteria

| Criterion | Result |
| --- | --- |
| Nhi (florist, Da Lat) sees work board, not revenue/avg ticket | Pass (role gate; no finance query) |
| `?city=danang` cannot expand Da Lat session | Pass (`resolveDashCity` + session scope) |
| Da Lat florist: no Inquiries nav / route | Pass (section min = manager) |
| Da Lat florist: customers only with Da Lat orders | Pass (`customerWhereForCityScope`) |
| Ops + production alerts city-filtered | Pass |
| Conflicting branch vs zone → branch wins | Pass (tests) |
| Manager sees order value / received / outstanding | Pass |
| Owner keeps network view when `both` | Pass |
| No new fulfillment statuses / no ACCEPT | Pass |
| No production DB writes | Pass |

## Automated tests

```
npm test
npx tsc --noEmit
```

Updated: `src/lib/staff-roles.test.ts` (city resolution, inquiries gate, finance gate).

## Manual UI (post-deploy staging)

1. Login as Da Lat florist → `/admin` work board; no finance tiles; no Inquiries.
2. Attempt `/admin/inquiries` → denied.
3. Attempt `/admin?city=danang` → still Da Lat data only.
4. Open a Da Nang-only customer id → 404.
5. Manager Da Lat → finance tiles + scoped customers.
6. Owner `both` → city chips + network stats.

Screenshots: capture on staging after Albert approves push (no prod).

## Deploy / rollback

1. Deploy app only (no migration).
2. Smoke florist + manager + owner logins.
3. Rollback: previous app SHA.
