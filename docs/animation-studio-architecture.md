# Sisters Flowers AI Animation Studio — architecture

Issue: [#344](https://github.com/AiBrainCore/SistersFlowers/issues/344)  
Branch: follow-up audit fixes on a branch from `main`
Scope of the earlier increment: AS-01 through AS-04 reliability and security corrections. AS-05 timeline compose is documented in `docs/animation-studio-as05.md`. AS-06 publishing activation and AS-07 analytics stay out of scope.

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
- The seed writes series, season 1, twenty draft episode shells, and character names. New seeds name the olive tree Cookie. If an IVORY series already exists, the seed returns it unchanged.

An existing `oliver` character is not renamed automatically. `/admin/animation/series/[id]` shows an owner preview, including the linked asset count. The restore runs only when an owner submits `RENAME_OLIVER_TO_COOKIE`. The character id stays the same, so assets and history remain attached. If Cookie and Oliver both exist, the restore stays blocked so a duplicate is not created. Approved episode titles and the series bible are not in this repository, so generic titles stay until that list is supplied.

## Jobs

Job status is a durable state machine. Illegal transitions throw. Terminal states are `succeeded`, `failed`, `cancelled`, and `rejected`.

Mock jobs enter `queued`. A worker claims a queued job with a lease token, reserves budget, then submits to the provider. Later status writes compare the current status and the claim token. A cancelled job rotates that token, so a stale worker cannot finish the job.

Each claimed transition extends the lease and records `heartbeatAt`. `processQueuedJobs` first recovers jobs whose lease has expired. A job left in `queued` or `reserved` can continue, because the provider call has not started. A job left in `submitting` becomes `ambiguous` and is never submitted again. A job left in `submitted`, `running`, `downloading`, or `composing` is resumed only after provider lookup, and that resume does not submit again.

If submission times out or throws after the attempt starts, the job becomes `ambiguous`. Reconciliation calls provider lookup by idempotency key. It never submits again. If the provider has no record, the job fails and the reservation is released. If the record exists, processing continues from `submitted`.

Paid job requests are stored as `awaiting_approval`, with a consent scope of provider, kind, and episode. Owner approval moves the job to `approved_pending_activation`. That status is not executable. The job is not queued, and no budget is reserved, while the paid provider has no valid estimate. The consent scope stays on the job and the approval record. The paid adapter still refuses to call a network API. Publishing requests are recorded as rejected with `publishing_disabled`.

## Budget

Costs are integer USD micro-units (`1 USD = 1_000_000`). Reservations run in a transaction. Window rows for month, day, and episode are inserted if missing, then locked with `SELECT … FOR UPDATE` in that order.

A reservation is refused when spent plus held plus the new amount would exceed the episode, day, or month limit. Day and month keys use `Asia/Ho_Chi_Minh`.

The same job id returns the existing hold. Capture and release lock the job row when a worker token is supplied, then lock the reservation row, then lock the windows. Only a reservation that is still `held` moves the windows, so parallel capture or release changes the counters once. If a window hold is smaller than the reservation, the transaction fails with `budget_accounting_corrupt` and does not clamp the counter to zero. Capture moves the hold into spent using the actual amount, which cannot exceed the reservation. Failure or cancellation releases a held reservation. Settings used for the limit check are loaded from the same database client as the reservation.

Default ceilings: episode $5, day $20, month $100. Mock estimates are small fixed amounts.

## Idempotency

`AnimJob.idempotencyKey` is unique. Replaying the same key with the same request hash returns the existing job. The same key with a different hash is rejected.

Mock provider submissions are unique on the same idempotency key, so a repeated submit returns the original provider job id.

## Webhooks

`POST /api/animation/webhooks/[provider]` verifies `x-animation-signature` as HMAC-SHA256 over `timestamp.body`, with a 300 second skew. The secret is `ANIMATION_STUDIO_WEBHOOK_SECRET` and is never returned to the client. The payload schema is checked before any job write. The route provider must be a known provider, and it must match the job provider. A provider job id is attached only while the job is in a submission state. Event ids are unique per provider. A repeated event id with the same body hash is acknowledged without a second side effect. The same event id with a different body is rejected. Webhook handling does not submit provider jobs and does not change job status.

## Downloads and FFmpeg

Provider URLs must be HTTPS, without credentials, and must resolve only to public addresses. Private, loopback, link-local, metadata hosts, and IPv4-mapped IPv6 forms of those addresses are rejected. The address accepted by that check is pinned to the HTTPS connection, so a later DNS answer cannot change the socket target. If `ANIMATION_STUDIO_DOWNLOAD_HOSTS` is set, the hostname must also be on that list. Redirects are followed manually, at most three times, and each hop is checked and pinned again. The body is read as a stream and aborted when it passes 25 MB, including when `Content-Length` is absent.

Uploads are accepted only when the declared type matches the file bytes. Images are decoded with Sharp. Audio and video are probed with ffprobe using a file-only protocol whitelist. SVG and markup uploads are rejected. Private files are created without following symlinks, and reads refuse a symlink or a path that resolves outside the storage root.

The FFmpeg worker runs one compose at a time, with a 90 second timeout, duration bounds, and an 80 MB output cap. The smoke-test output is H.264 MP4 at 1080×1920, a generated tone tagged `vie`, and English `mov_text` captions tagged `eng`. That tone is a placeholder. It is not Vietnamese speech, and the solid background is not scene animation. Temporary compose directories are removed after success or failure.

Local disk storage is suitable for a single-server pilot. A private Supabase Storage bucket is the better store if generation later runs on more than one server. That move is not part of this correction.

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

The Animation Studio GitHub workflow runs typecheck, targeted lint, unit tests, and integration tests against an ephemeral Postgres service. It does not run `npm run build` and does not use a production database.
