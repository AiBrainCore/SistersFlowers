# IVORY S01E01 V17 production import

## Source of truth

Workspace attachment `ivory-s01e01-v17-source-inventory.json` was **not available** in the agent environment.

Inventory was reconstructed from fal compose request:

- `fal-ai/ffmpeg-api/compose`
- Request ID: `01a27aaa-4059-7a11-92b8-afd6013e2808`
- File: `content/animation/ivory/ivory-s01e01-v17-source-inventory.json`

## Assets

| Role | Source |
|---|---|
| Master MP4 | `…/s79nRI4NK7yirASIf8DTl_output.mp4` |
| Thumbnail | `…/FV-iXWkdwhdeg59qz4YKB_first_frame.jpg` |
| 12 scene MP4s | compose picture track keyframes (10s each) |
| Original soundtrack MP3 | ElevenLabs music `01a279a4-7579-7102-b2f8-21453c0bfc93` |
| Normalized WAV | `…/CZkQ4B6XgDvxDCTwQS2Wi_normalized_audio.wav` (~92 MiB) |

### Verified master (CDN, 2026-12-16 Asia/Ho_Chi_Minh)

| Metric | Value |
|---|---|
| Bytes | 10 226 633 |
| SHA-256 | `8a2ebe5153b228ee855cdf2b6767b675722a22fe7c3d3c90dd52865b7d19f0f4` |
| Duration | 121.542 s |

## Ingestion rules

- No paid generation / re-edit / redub
- Scenes → private `AnimAnimationClip` library assets (not public episode parts)
- Large WAV → `url_import_large_audio` (120 MiB cap)
- Episode version **V17** becomes active approved master; `publishStatus=ready`
- `subtitleAssetId` cleared (no old unverified subs)
- Social caption/hashtags/premiere/pinned comment: **blocked** until original inventory fields are supplied

## Admin

`/admin/animation/series/{ivoryId}/production-import` → **Import V17 Final Master**

## SEO (when published)

- Localized metadata + hreflang via `buildPageMetadata`
- `VideoObject` JSON-LD on public episode watch page
- `/series/...` entries in `/sitemap.xml`
- `/video-sitemap.xml` for published episode videos only
