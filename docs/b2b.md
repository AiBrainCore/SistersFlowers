# Sisters Flowers — B2B contacts & campaigns

Local module for business outreach. **Not** shop Customers / Users. Real SMTP stays disabled until Albert explicitly enables it after DKIM + compliance review.

## Modules

| Area | Path | Notes |
| --- | --- | --- |
| Contacts | `/admin/b2b-contacts` | Owner-only contact book, CSV import/export, consent |
| Templates | `src/lib/b2b/templates.ts` | Versioned registry; `hotel-intro-vi` v1 approved |
| Campaigns | `/admin/b2b-contacts/campaigns` | Approve → queue → drain |
| Queue | Postgres `B2bCampaignRecipient` + `/api/cron/b2b-queue` | Atomic claim/lease |
| History | Contact card messages + campaign recipient rows | UNIFIED history per contact |
| Analytics | `/admin/b2b-contacts/analytics` | Counts only — no open/click tracking |

## Concepts (kept separate)

1. **Lifecycle stage** — `new | contacted | talking | customer | archived`
2. **Consent** — `UNKNOWN | GRANTED | REVOKED` (+ `EmailSuppression`)
3. **Campaign participation** — recipient rows / statuses
4. **Commercial interests** — many per contact (`flowers`, `print_3d`, …)

## Segments (extensible)

`hotel`, `resort`, `apartment`, `restaurant`, `cafe`, `corporate`, `event_wedding`, `retailer`, `floristry`, `manufacturing_3d`, `other`

## Sending gates

All must pass for real SMTP:

1. Global **emergency stop** OFF (`B2bSendControl`)
2. `B2B_EMAIL_ENABLED=1`
3. `B2B_MAIL_ADAPTER=smtp`
4. Contact consent `GRANTED` and not suppressed
5. Campaign approved fingerprint still matches (campaign path)

Individual and campaign paths set `disableTeamBcc: true`. Transactional order mail is unchanged.

## Individual vs advertising

- **Individual** — contact card → prepare letter → confirm → one send (`B2bMessage.kind=individual`)
- **Advertising campaign** — campaign approve freezes recipient/subject/HTML snapshots → queue

Document VN advertising-email requirements before enabling real sends. Approved `hotel-intro-vi` subject/body/legal block must not change without owner approval.

### Legal text note (blocker for production copy)

Approved template currently ships:

- `CÔNG TY TNHH SISTERS FLOWERS`
- MST `0402369164`

Founder ops notes may reference a different legal entity / MST. **Do not change template text without Albert’s written approval.**

## Migrations

- `20261216120138_b2b_contacts`
- `20261216130000_b2b_v2_campaigns_queue`

Apply only on isolated local/test DB — never against production from this agent workflow without release approval.

## Env

```bash
B2B_EMAIL_ENABLED=0
B2B_MAIL_ADAPTER=mock
# Cron: GET/POST /api/cron/b2b-queue with CRON_SECRET
# B2B_GLOBAL_DAILY_LIMIT=80  # Asia/Ho_Chi_Minh day, all campaigns
```

## Rate limits (production floor)

| Limit | Value |
| --- | --- |
| Min interval between campaign sends | **30s** (`B2B_MIN_INTERVAL_SECONDS`) — tests use injectable clock; do not lower |
| Default interval | 120s |
| Global daily cap | 80 (override `B2B_GLOBAL_DAILY_LIMIT`) |
| Per-campaign daily | campaign `dailyLimit` |

## Queue reliability (short)

- Atomic claim + lease; concurrent workers safe via `updateMany` claim token
- Expired `sending` → `unknown` (manual review; **no** auto-retry after uncertain SMTP)
- Emergency stop + consent rechecked immediately before transport
- Isolated from transactional order mail (`disableTeamBcc`)

## Tests

```bash
B2B_TEST_DATABASE_URL="$DATABASE_URL" npx tsx --test src/lib/b2b/*.test.ts src/lib/mail/send-bcc.test.ts
# Full suite: npm test
```

Release docs: `docs/b2b/B2B_V1_V2_ACCEPTANCE_REPORT.md`, `RELEASE_CHECKLIST.md`, `OPERATOR_GUIDE.md`, `TEST_RESULTS.md`.

## V3+ extension points (not built)

CRM stages/meetings, quotes/contracts, cost margins, 3D manufacturing orders, AI BI — reuse `B2bContact` + interests; do not fork a second CRM table.
