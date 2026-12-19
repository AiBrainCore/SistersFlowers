# IVORY S01E01 Final Master V8 — import (Phase B)

**No paid fal generation.** Import copies CDN bytes into Sisters Flowers private storage.

## Identity

| Field | Value |
|---|---|
| Series | IVORY — After Hours |
| Season | 01 — The Secret Admirer |
| Episode | 01 — The Black Envelope |
| Version | **V8** (Approved Final Master) |
| Approval date | 2026-12-15 (Asia/Ho_Chi_Minh) |
| Language | Vietnamese |
| Aspect | 9:16 |
| Target duration | 120s |
| **Measured duration (CDN verify)** | **121.542s (~2:01.5)** |
| Submission key | `ivory-s01e01-v8-master` |

## Verified CDN master (2026-12-15)

| Metric | Value |
|---|---|
| URL | `https://v3b.fal.media/files/b/0ab68806/vnNobW4hV0ctT58bBc3hQ_output.mp4` |
| MIME | `video/mp4` |
| Byte size | `10543749` (~10.1 MiB) |
| SHA-256 | `62d41e913ee1473c3426f47471b83651f794d16765ed1ff87a329221c6e4a00e` |

Verify anytime (no DB): `node --import tsx scripts/verify-ivory-v8-cdn.mjs`

## Admin import

1. Seed IVORY if needed (`/admin/animation`).
2. Open `/admin/animation/series/{ivoryId}/production-import`.
3. Click **Import V8 Final Master** (owner only). Optional dry-run checkbox.
4. Open the linked episode page → play / download master, thumbnail, soundtrack.
5. Editorial `status=approved`, website `publishStatus=ready` — **not** `published`.

Code: `importIvoryS01E01V8` in `src/features/animation-studio/ivory-v8-import.ts`.

## Also imported

- Thumbnail first frame
- Normalized soundtrack WAV
- Corrected scene 01:20–01:30 (Mochi Ninja & Cookie) + reference still
- Production Bible snippet appended to series `bibleNotes`
- `AnimEpisodeVersion` row V8 (`approvalStatus=approved`, `isActiveMaster=true`)

## Constraints

- Idempotent stable storage keys under `private/animation/series/ivory/...`
- Does not publish to storefront or social
- Does not call fal queue / paid generate APIs
