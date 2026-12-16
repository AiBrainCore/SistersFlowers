# B2B operator guide (V1 + V2)

Owner-only admin module at `/admin/b2b-contacts`. Separate from shop Customers / Users.

## Daily safe mode (R3)

Use the contact book, CSV import, templates, and campaign **preparation** with:

1. Emergency stop **ON** (banner on overview + campaigns)
2. `B2B_EMAIL_ENABLED=0`
3. `B2B_MAIL_ADAPTER=mock`

Cron may run; with stop ON it returns `{ stopped: true, count: 0 }` and does not SMTP.

## Concepts (do not conflate)

| Concept | Meaning |
| --- | --- |
| Lifecycle stage | `new` → `contacted` → `talking` → `customer` / `archived` |
| Consent | `UNKNOWN` / `GRANTED` / `REVOKED` + evidence; required for outreach |
| Suppression | `EmailSuppression` row blocks send regardless of consent |
| Interests | Multi-select commercial interests (`flowers`, `print_3d`, …) |
| Campaign status | draft → approved → running / paused / cancelled / completed |

## Workflows

### Contacts

1. Create manually or **Import CSV** (preview → commit).
2. Record consent with evidence before outreach.
3. Set interests / segment / city.
4. Contact card shows history (individual + campaign messages).

### Individual letter

1. Contact → compose / prepare (`hotel-intro-vi` v1).
2. Preview stored HTML → confirm.
3. With mock adapter → `TESTED` (no SMTP). Real SMTP still blocked by emergency stop + env gates.

### Advertising campaign

1. **Campaigns** → create (interval ≥ 30s, daily limit).
2. Add recipients (consent-eligible).
3. **Approve** — freezes subject/HTML snapshots + fingerprints.
4. **Start** only with matching approval fingerprint.
5. Queue drains via `/api/cron/b2b-queue` when stop OFF and env allows.
6. **Pause** / **Cancel** from campaign detail. Cancel clears open queued/claimed rows.

### Emergency stop

- Toggle on **Campaigns** page (owner).
- Checked again **immediately before SMTP**.
- Does **not** affect transactional order / auth emails.

### Suppression

Suppressed emails cannot pass the send gate. Manage via existing suppression store; contact/compose UI surfaces blocked state.

## Environment variables (no secrets in git)

| Variable | Purpose | Safe default |
| --- | --- | --- |
| `B2B_EMAIL_ENABLED` | Master enable for real B2B SMTP | unset / `0` |
| `B2B_MAIL_ADAPTER` | `mock` \| `smtp` | `mock` |
| `B2B_GLOBAL_DAILY_LIMIT` | Cap across all campaigns (Saigon day) | `80` |
| `CRON_SECRET` | Auth for `/api/cron/b2b-queue` (Bearer or `?secret=`) | required on VPS |

From / reply-to for B2B: `info@sistersflowers.vn` (code constants).

## Cron (VPS)

Same auth pattern as `/api/cron/notifications` and `/api/cron/google-reviews`:

- Missing `CRON_SECRET` → HTTP `503` `cron_not_configured`
- Wrong secret → HTTP `401` `unauthorized`
- OK + emergency stop → HTTP `200` `{ ok, stopped: true, count: 0 }`

Suggested: every 1–2 minutes, `limit=5`.

## Interval justification

- **Minimum 30 seconds** between campaign sends — production safety floor.
- Tests advance an injectable clock (`src/lib/b2b/clock.ts`); they must **not** lower this floor.
- Default **120 seconds** for new campaigns.

## Isolation from shop mail

B2B campaign/individual path sets `disableTeamBcc: true` and uses B2B-specific `eventKey` / `relatedType`. Order confirmation and other transactional mail are unchanged.

## Legal / compliance (operator reminders)

- Do not edit approved `hotel-intro-vi` legal block / MST without Albert’s written OK.
- Record consent evidence before GRANTED.
- R4/R5: mail auth (SPF/DKIM/DMARC) + VN advertising-email rules before real sends.
