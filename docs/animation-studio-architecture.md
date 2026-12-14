# Sisters Flowers AI Animation Studio — architecture

Issue: [#344](https://github.com/AiBrainCore/SistersFlowers/issues/344)  
Branch: `feat/sf-ai-animation-studio`  
Scope of this increment: AS-01 through AS-04. AS-05 pilot production, AS-06 publishing activation, and AS-07 analytics are out of scope.

## Isolation

Animation Studio uses its own Prisma models (`Anim*`) and does not reference Product, Order, Payment, checkout, or pricing tables.

Shop catalog images stay in the public `catalog` bucket. Animation assets are written under `.data/animation-studio` (or `ANIMATION_STUDIO_STORAGE_DIR`) with mode `0600`. They are served only through `/api/admin/animation/assets/[id]` after a manager or owner session check. No public URL is issued.

The module is admin-only. Storefront routes are unchanged.

## Feature flag

`AnimStudioSetting` is a singleton. `enabled` defaults to false. Owners can enable or disable the studio from `/admin/animation`. Enabling the studio does not enable paid generation or publishing. `paidGenerationEnabled` and `publishingEnabled` stay false, and the enable action writes them back to false.

Managers and owners can use the studio. Florists and viewers cannot open `/admin/animation`. Budget changes, the module flag, script approval, asset approval, paid-generation decisions, and publish attempts are owner-only.

## Domain

- Series, seasons, and episodes carry titles in `en`, `vi`, `ru`, `ko`, and `zh`.
- Script saves always insert a new `AnimScriptVersion`. Approval marks one version approved and supersedes the previous approved version.
- Characters are roster records. Uploaded assets start unapproved.
- IVORY is seeded only by `npm run animation:seed-ivory` with `ANIMATION_STUDIO_SEED_IVORY=1`, or by the explicit owner action in admin. `prisma/seed.ts` and `npm run build` do not create IVORY rows.
- The seed writes series, season 1, twenty draft episode shells, and character names from the issue. It does not write scripts, reference images, or approved assets.

## Jobs

Job status is a durable state machine. Illegal transitions throw. Terminal states are `succeeded`, `failed`, `cancelled`, and `rejected`.

Mock jobs enter `queued`. A worker claims a queued job with a lease, reserves budget, then submits to the provider.

If submission times out or throws after the attempt starts, the job becomes `ambiguous`. Recovery calls provider lookup by idempotency key. It never submits again. If the provider has no record, the job fails and the reservation is released. If the record exists, processing continues from `submitted`.

Paid job requests are stored as `awaiting_approval`. Owner approval is recorded, and the paid adapter still refuses to call a network API. Publishing requests are recorded as rejected with `publishing_disabled`.

## Budget

Costs are integer USD micro-units (`1 USD = 1_000_000`). Reservations run in a transaction. Window rows for month, day, and episode are inserted if missing, then locked with `SELECT … FOR UPDATE` in that order.

A reservation is refused when spent plus held plus the new amount would exceed the episode, day, or month limit. Day and month keys use `Asia/Ho_Chi_Minh`.

The same job id returns the existing hold. Capture moves the hold into spent using the actual amount, which cannot exceed the reservation. Failure or cancellation releases a held reservation.

Default ceilings: episode $5, day $20, month $100. Mock estimates are small fixed amounts.

## Idempotency

`AnimJob.idempotencyKey` is unique. Replaying the same key with the same request hash returns the existing job. The same key with a different hash is rejected.

Mock provider submissions are unique on the same idempotency key, so a repeated submit returns the original provider job id.

## Webhooks

`POST /api/animation/webhooks/[provider]` verifies `x-animation-signature` as HMAC-SHA256 over `timestamp.body`, with a 300 second skew. The secret is `ANIMATION_STUDIO_WEBHOOK_SECRET` and is never returned to the client. Event ids are unique per provider, so retries are acknowledged without a second side effect. Webhook handling does not submit provider jobs.

## Downloads and FFmpeg

Provider URLs must be HTTPS, without credentials, and must resolve only to public addresses. Private, loopback, link-local, and metadata hosts are rejected. Redirects are followed manually, at most three times, and each hop is checked again. Downloads are capped at 25 MB.

The FFmpeg worker runs one compose at a time, with a 90 second timeout, duration bounds, and an 80 MB output cap. Output is H.264 MP4 at 1080×1920, AAC audio tagged `vie`, and English `mov_text` captions tagged `eng`. Mock audio is a generated tone used as the Vietnamese track placeholder until approved voice assets exist.

## Security notes

- Secrets are not written to job error messages. Log redaction strips secret-looking keys.
- Admin asset responses use `Cache-Control: private, no-store`.
- RLS is enabled on Animation Studio tables and `anon` / `authenticated` are revoked, so the Data API cannot read unreleased scripts. The application connects as the table owner through Prisma.
- Existing `npm run build` runs `prisma migrate deploy` and seed. Run it only against an isolated database.

## Tests

```bash
npm run test:animation
```

Integration coverage uses `ANIMATION_STUDIO_TEST_DATABASE_URL` and is skipped when that variable is unset.
