# B2B V1 + V2 — Production release checklist

**Branch:** `cursor/b2b-contacts-1ff1`  
**Scope:** Contacts, CSV, templates, campaigns, Postgres queue, emergency stop.  
**Out of scope this release:** V3 CRM, quotes, contracts, 3D manufacturing orders, real SMTP enablement.

## Hard constraints until Albert approves R5

- [x] Emergency stop **ON** by default (`B2bSendControl`)
- [x] `B2B_EMAIL_ENABLED` unset/`0`
- [x] `B2B_MAIL_ADAPTER=mock` (or unset → mock outside production smtp path)
- [ ] No real SMTP sends
- [ ] No DNS / SPF / DKIM / DMARC changes in this deploy step
- [ ] No legal-entity / MST template edits without written approval

## R3 — Deploy with sending disabled (ops)

1. **Backup** Postgres (full logical dump or provider snapshot) before migrate.
2. Confirm deploy targets **staging** or production only after Albert OK — never run agent migrate against production from laptop/agent.
3. Apply migrations (additive B2B tables only):
   - `20261216120138_b2b_contacts`
   - `20261216130000_b2b_v2_campaigns_queue`
4. Set env (see OPERATOR_GUIDE) with send flags **off**.
5. Deploy app build that includes `/admin/b2b-contacts` + `/api/cron/b2b-queue`.
6. Schedule cron (same pattern as notifications / google-reviews):

```bash
# every 1–2 minutes — Bearer CRON_SECRET
curl -sS -X POST -H "Authorization: Bearer $CRON_SECRET" \
  "https://<host>/api/cron/b2b-queue?limit=5"
```

7. Smoke (owner account):
   - Open `/admin/b2b-contacts` — emergency stop banner visible.
   - Create contact, CSV preview, draft campaign — **no** SMTP.
   - `GET /api/cron/b2b-queue` without secret → `401`/`503`; with secret + stop ON → `{ stopped: true, count: 0 }`.
8. Confirm transactional order emails still work (place test order or trigger known mail path).

## Rollback

1. **App rollback** to previous release artifact / git SHA (preferred).
2. Leave B2B tables in place (safe empty); or stop routing to admin nav if needed.
3. **Do not** drop B2B tables in panic unless backup restored — data loss risk.
4. Disable cron entry for `/api/cron/b2b-queue`.
5. Keep `B2B_EMAIL_ENABLED=0` and emergency stop ON.

## Migration compatibility

| Item | Notes |
| --- | --- |
| Additive only | New `B2b*` models + indexes; no shop order schema rewrites |
| Shared | Uses existing `EmailSuppression` for suppression checks |
| Isolation | B2B `sendMail` uses `disableTeamBcc: true`, `transactional: false`, separate event keys |
| Default stop | `B2bSendControl.emergencyStop` defaults **true** |

## Interval / rate limits (production rules)

| Limit | Value | Justification |
| --- | --- | --- |
| Min campaign interval | **30s** (`B2B_MIN_INTERVAL_SECONDS`) | Floor against accidental burst; tests use injectable clock, not a weaker floor |
| Default interval | **120s** | Conservative outreach pacing |
| Per-campaign daily limit | Campaign field (default 40) | Operator-set |
| Global daily limit | **80** (`B2B_GLOBAL_DAILY_LIMIT`, override via env) | Cap across **all** campaigns, Asia/Ho_Chi_Minh day |
| Queue lease | `B2B_QUEUE_LEASE_MS` | Claim/lease; expired `sending` → `unknown` (no auto-retry) |

## Sign-off gates before R5 (controlled real send)

- [ ] SPF / DKIM / DMARC reviewed for `info@sistersflowers.vn`
- [ ] VN advertising-email / consent process documented
- [ ] TNHH / MST copy approved in writing
- [ ] Controlled mailbox test plan agreed
- [ ] Albert explicitly clears emergency stop + enables env flags
