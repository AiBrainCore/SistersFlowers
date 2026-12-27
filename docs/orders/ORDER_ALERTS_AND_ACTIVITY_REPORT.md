# Order activity history + proactive production alerts

**Branch:** `cursor/order-activity-alerts-1ff1` (local only — no push/PR until Albert approves)  
**Date:** 2026-12-17 (Asia/Saigon)  
**Scope:** Accurate staff activity + deadline monitoring. Does not reintroduce Accept. No new fulfillment statuses.

---

## Audit findings (DL-261217-003 style)

### Why UI shows WAITING but Timeline showed `New → New`

| Layer | Meaning |
| --- | --- |
| DB `Order.status` | Studio early work stays `"new"` until Making |
| Board **Waiting** | `status` early + `acknowledgedAt` set (Accept removed) |
| Timeline | Logged **DB** status labels; edit/payment wrote `from=to=new` |

So Waiting ≠ a DB status. Payment and “Edited details” were not status changes — they still appended `New → New` rows and exposed `staff:<cuid>:Name`.

### Staff activity log

`StaffAuditLog` already stores who/when/action. Edit meta was a **snapshot**, not a field diff. UI never rendered `meta`, so “Edited details” answered *who worked*, not *what changed*.

### Duplicate panels

Timeline (`OrderStatusHistory`) and Staff activity (`StaffAuditLog`) overlapped by design. Going forward the detail page shows one **Order activity history** feed.

---

## What we changed

### Activity history

- Field-level diffs on detail edit (`meta.changes`); **no audit row** when nothing changed.
- Stop writing same-status `OrderStatusHistory` for edit/payment noise.
- `staffActor` no longer embeds staff cuid (new rows). Display parser strips legacy `staff:cuid:Name`.
- Unified `OrderActivityHistory` UI: audit + **real** status transitions only.
- Studio DB `new` labeled as **Waiting** in activity status arrows when board-aware.

### Proactive alerts

- `listProductionAlerts` / `evaluateOrderProductionAlert` using `productionDate` + delivery time (Asia/Saigon).
- Severities: **reminder / urgent / critical** via `PRODUCTION_ALERT_CONFIG` (documented, not hard business law).
- Orders board panel: visual severity, counter, Enable sound / Mute, Mute 30 min (localStorage — sound only).
- Quick actions: Open, Start making, Mark ready (reuses existing status actions; never auto-Ready on mute).
- Card left-edge highlight by severity; detail banner when that order is overdue.
- Production alerts clear when stage is Ready/Done/Cancelled; Ready may still get delivery reminders near handover.

### Defaults

Production alerts for acknowledged orders that are waiting or being made count working hours before the delivery or pickup time. The studio works from **07:00 to 20:30 Asia/Saigon**. Time between 20:30 and 07:00 is excluded, so the alert severity stays the same overnight.

| Working time remaining | Alert |
| --- | --- |
| More than 4 hours | No alert |
| 4 hours or less, more than 2 hours | **reminder** |
| 2 hours or less, more than 1 hour | **urgent** |
| 1 hour or less, including overdue | **critical** |

Examples:

| Delivery or pickup | Reminder | Urgent | Critical |
| --- | --- | --- | --- |
| 07:00 | Previous day 16:30 | Previous day 18:30 | Previous day 19:30 |
| 08:00 | Previous day 17:30 | Previous day 19:30 | Same day 07:00 |
| 11:00 | Same day 07:00 | Same day 09:00 | Same day 10:00 |
| 15:00 | Same day 11:00 | Same day 13:00 | Same day 14:00 |

An order created or acknowledged after a threshold has passed immediately shows the corresponding alert. For an exceptional delivery outside working hours, alerts count back from the nearest preceding working time. An order is marked overdue only when its actual delivery or pickup time arrives. The alerts panel shows the delivery day for future-day orders.

If an order has no delivery date, 20:00 on its production date is used as a fallback. Ready orders retain their delivery alerts: reminder 3 hours before delivery, urgent 1.5 hours before, and critical at the delivery time. Deposit alerts are unchanged.

The network city switcher is hidden when creating, viewing, or editing a single order. The order's own branch field determines its city.

Branch open-hours table **not** added yet (Branch has no schedule fields). Documented as follow-up.

---

## Browser / sound limitations

- In-tab Web Audio beep requires user gesture (“Enable sound”) and an open admin tab.
- Mute does **not** resolve the operational problem — only silences / snoozes UI sound for that device.
- Closed browser / asleep phone will not beep. Future: reuse staff Web Push + owner escalation (out of this pass).

---

## Migrations

None required for activity diffs (JSON `meta`) or computed alerts.  
Optional later: `ProductionAlertState` / `BranchHours` if mute must sync across devices.

---

## Tests

- `src/lib/order-activity.test.ts`
- `src/lib/order-production-alerts.test.ts`
- Full suite + `tsc --noEmit` before handoff

---

## Ops instructions

1. Open `/admin/orders` — alerts panel lists production/delivery risks.
2. Enable sound once per browser if audible cues are wanted.
3. When flowers are done → **Mark ready** (or status radio on the order). Do not mute to “clear” work.
4. New edits show changed fields in Order activity history; old `New → New` rows remain in DB but are hidden from the unified feed.

---

## Remaining risks / follow-ups

- Shop checklist may block Ready quick-action — staff may need Open order.
- Historical edit rows before this change still lack field diffs (cannot invent them).
- Push/mobile escalation and persistent cross-device mute not in this pass.
- No production DB changes, no push/PR/deploy without Albert OK.
