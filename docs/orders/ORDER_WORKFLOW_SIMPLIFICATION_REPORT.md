# Order workflow simplification & production calendar

**Branch:** `cursor/order-workflow-simplify-1ff1` (local; no push/PR until Albert approves)  
**Date:** 2026-12-17 (Asia/Saigon)  
**Decision:** Owner + store manager — remove mandatory Accept; keep WAITING → MAKING → READY → DELIVERED (+ CANCEL).

## Previous vs approved workflow

| Step | Before | After |
| --- | --- | --- |
| Manual create | → New → **Accept** → Waiting | → **Waiting** immediately (`acknowledgedAt` set) |
| Online checkout | → New / awaiting_payment | Unpaid stays New (no Accept UI) |
| Verified payment | Confirm paid (+ often ack) | Confirm paid → **Waiting** (`acknowledgedAt`) |
| Fulfillment | Making → Ready → Delivered | Unchanged |
| Accept button | Board + detail | **Removed** from UI |

## What Accept was in code

Not a DB status. Board **New** = early status + `acknowledgedAt === null`. **Waiting** = same + `acknowledgedAt` set. `acceptOrderAction` only set that timestamp.

## Removed / changed

- Accept buttons on `/admin/orders` board and detail
- Manual create auto-sets `acknowledgedAt` + history note
- `markIntentPaidAndAdvance` + confirm paid path set `acknowledgedAt`
- Legacy `acceptOrderAction` kept as **deprecated reconciler** (studio or paid/deposit/cod only) — not linked in UI
- New optional `Order.productionDate` (Saigon YMD)
- Calendar modes: **Work plan** (default) vs **Deliveries**
- Early delivery (&lt; 10:00) suggests previous-day production
- Card Today/Tomorrow suppressed when viewing that delivery day (fixes redundant “Tomorrow” on tomorrow’s list)

## Database

Migration: `20261217120000_order_production_date`

- Additive `productionDate` + indexes
- Backfill: copy `deliveryDate`; early-morning times → previous calendar day
- Does **not** delete `acknowledgedAt` or history rows

### Historical compatibility

| Category | Behavior |
| --- | --- |
| Studio create going forward | Waiting immediately |
| Paid / deposit / COD unacked legacy | Payment confirm or deprecated reconciler → Waiting |
| Unpaid online New | Stay New until verified payment (no Accept) |
| Completed / cancelled / in-progress | Untouched |
| Accept audit history | Preserved |

## Calendar

- **Work plan:** `productionDate = day`, plus legacy null + delivery day / next-day early morning heuristic
- **Deliveries:** `deliveryDate = day` (today also includes undated)
- TZ: `Asia/Saigon` via existing helpers

## Tests

```
npm test → 229/229 pass
npx tsc --noEmit → clean
```

New/updated: `order-production-plan.test.ts`, `order-board-when.test.ts`.

## Deploy / rollback (when approved)

1. Backup DB
2. Deploy app + migrate (additive)
3. Smoke: create studio order → Waiting; no Accept button; Work plan shows early-morning prep day
4. Rollback: previous app SHA; leave `productionDate` column (safe)

## Remaining risks

- Legacy null `productionDate` relies on SQL early-time heuristics until edit/backfill
- `acknowledge` paid button still exists for ops alerts — overlaps old Accept semantics; safe with auto-ack on payment
- Screenshots of live admin need owner session (not committed in this pass if UI server unavailable)

## Not in scope

ONE PRICE, payment providers, inventory/BOM, new fulfillment statuses, production DB access, push/PR/deploy without Albert OK.

---

## Follow-up UX (2026-12-17) — Waiting / New / fulfill badges

| Rule | Behavior |
| --- | --- |
| **New** | Web unpaid only (`acknowledgedAt` null). Payment hint only for non-studio New. |
| **Manual create** | Must choose deposit (>0), paid, or trusted COD — no plain unpaid. → Waiting. |
| **Trusted COD** | Friend/family / guaranteed guest; pay on pickup or delivery; no deposit. |
| **Legacy studio New** | Migration `20261217140000_studio_ack_waiting` sets `acknowledgedAt` for studio rows still null. |
| **Badges** | Waiting = green; Delivery/Pickup = small color-coded fulfill badges (not plain text next to status). |
